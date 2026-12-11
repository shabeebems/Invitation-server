import { Request } from "express";
import { inject, injectable } from "inversify";
import { Types } from "mongoose";
import { BadRequestError, NotFoundError } from "../../common/errors";
import { assertAndClampContent } from "../../common/helpers/assert-content-limits";
import { groupThemes } from "../../common/helpers/group-themes";
import { guard } from "../../common/helpers/guard";
import {
  categoryNameFrom,
  parseTemplateContent,
  requestBody,
} from "../../common/helpers/parse-template-content";
import {
  clampEnabledSections,
  familyFromTemplateSlug,
} from "../../common/helpers/template-sections";
import { deleteCloudinaryImage, isManagedCloudinaryId, uploadTemplateImage } from "../../config/cloudinary";
import TYPES from "../../constants/types";
import { toTemplateJson } from "../../mappers/template.mapper";
import {
  ITemplate,
  ITemplateContent,
  compactTemplateContent,
  contentFamilyFromCategory,
  droppedProgramPhotoIds,
  findTemplateImage,
  restoreProgramPhotos,
} from "../../models/template.model";
import type ITemplateRepository from "../../repositories/interfaces/template-repository.interface";
import type IThemeRepository from "../../repositories/interfaces/theme-repository.interface";
import ITemplateService from "../interfaces/template-service.interface";

@injectable()
export default class TemplateService implements ITemplateService {
  constructor(
    @inject(TYPES.ITemplateRepository) private readonly templateRepository: ITemplateRepository,
    @inject(TYPES.IThemeRepository) private readonly themeRepository: IThemeRepository
  ) {}

  async list(options?: { includeInactive?: boolean }) {
    return guard("Could not load templates", async () => {
      const templates = options?.includeInactive
        ? await this.templateRepository.findAll()
        : await this.templateRepository.findActive();
      return this.withThemes(templates);
    });
  }

  async show(slug: string, options?: { includeInactive?: boolean }) {
    return guard("Could not load template", async () => {
      const normalized = slug.trim();

      if (!normalized) {
        throw new BadRequestError("Template slug is required");
      }

      const template = await this.templateRepository.findBySlug(normalized);

      if (!template || (!options?.includeInactive && !template.isActive)) {
        throw new NotFoundError("Template not found");
      }

      const [json] = await this.withThemes([template]);
      return json;
    });
  }

  async update(slug: string, body: unknown, file?: Request["file"]) {
    return guard("Could not update template", async () => {
      const normalized = slug.trim();

      if (!normalized) {
        throw new BadRequestError("Template slug is required");
      }

      const existing = await this.templateRepository.findBySlug(normalized);

      if (!existing) {
        throw new NotFoundError("Template not found");
      }

      const fields = requestBody(body);

      // Image upload: patch only that slot/index — never overwrite the rest of the doc.
      if (file) {
        return this.updateTemplateImage(existing, normalized, fields, file);
      }

      const currentContent = JSON.parse(JSON.stringify(existing.content || {})) as ITemplateContent;
      const patch = assertAndClampContent(parseTemplateContent(fields.content), currentContent);
      const content: ITemplateContent = { ...currentContent, ...patch };

      if (patch.galleryItems) {
        const previousItems = currentContent.galleryItems || [];
        content.galleryItems = patch.galleryItems.map((item, index) => ({
          eyebrow: item.eyebrow || "",
          title: item.title || "",
          caption: item.caption || "",
          url: item.url || previousItems[index]?.url || "",
          publicId: item.publicId || previousItems[index]?.publicId || "",
        }));

        const nextIds = new Set(content.galleryItems.map((item) => item.publicId).filter(Boolean));
        for (const item of previousItems) {
          if (item.publicId && !nextIds.has(item.publicId) && isManagedCloudinaryId(item.publicId)) {
            await deleteCloudinaryImage(item.publicId);
          }
        }
      }

      if (patch.programItems) {
        content.programItems = restoreProgramPhotos(patch.programItems, currentContent.programItems);
      }

      if (patch.loveStoryItems) {
        const previousItems = currentContent.loveStoryItems || [];
        content.loveStoryItems = patch.loveStoryItems.map((item, index) => ({
          icon: item.icon || "",
          date: item.date || "",
          place: item.place || "",
          title: item.title || "",
          url: item.url || previousItems[index]?.url || "",
          publicId: item.publicId || previousItems[index]?.publicId || "",
        }));

        const nextIds = new Set(content.loveStoryItems.map((item) => item.publicId).filter(Boolean));
        for (const item of previousItems) {
          if (item.publicId && !nextIds.has(item.publicId) && isManagedCloudinaryId(item.publicId)) {
            await deleteCloudinaryImage(item.publicId);
          }
        }
      }

      if (Array.isArray(patch.enabledSections)) {
        content.enabledSections = clampEnabledSections(
          familyFromTemplateSlug(normalized),
          patch.enabledSections
        );
      }

      if (patch.programItems) {
        for (const id of droppedProgramPhotoIds(content.programItems, currentContent.programItems)) {
          if (isManagedCloudinaryId(id)) {
            await deleteCloudinaryImage(id);
          }
        }
      }

      const payload = {
        content: compactTemplateContent(
          content,
          contentFamilyFromCategory(categoryNameFrom(existing))
        ) as ITemplateContent,
      };

      const template = await this.templateRepository.updateBySlug(normalized, payload);
      const [json] = template ? await this.withThemes([template]) : [];
      return json;
    });
  }

  private fieldString(fields: Record<string, unknown>, key: string): string {
    const raw = fields[key];
    if (Array.isArray(raw)) {
      return String(raw[0] ?? "").trim();
    }
    return String(raw ?? "").trim();
  }

  private async uploadOrThrow(file: NonNullable<Request["file"]>) {
    try {
      return await uploadTemplateImage(file);
    } catch (error) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message || "")
          : "";
      const friendly =
        /file size too large/i.test(message)
          ? "Photo is too large for upload (max 10MB). Try a smaller image."
          : message;
      console.error("[template.upload]", friendly || error);
      throw new BadRequestError(friendly || "Could not upload image to storage");
    }
  }

  /** Upload one photo and atomically write only that slot / content index. */
  private async updateTemplateImage(
    existing: ITemplate,
    slug: string,
    fields: Record<string, unknown>,
    file: NonNullable<Request["file"]>
  ) {
    const uploaded = await this.uploadOrThrow(file);
    const slot = this.fieldString(fields, "imageSlot") || "hero";
    const content = (existing.content || {}) as ITemplateContent;

    let previousPublicId = "";
    let template: ITemplate | null = null;

    if (slot === "gallery" || slot === "loveStory" || slot === "program") {
      const collection =
        slot === "gallery" ? "galleryItems" : slot === "loveStory" ? "loveStoryItems" : "programItems";
      const indexField =
        slot === "gallery" ? "galleryIndex" : slot === "loveStory" ? "loveStoryIndex" : "programIndex";
      const index = Number(this.fieldString(fields, indexField));
      const items = (content[collection] || []) as { url?: string; publicId?: string }[];

      if (!Number.isInteger(index) || index < 0 || index >= items.length) {
        throw new BadRequestError(`Invalid ${slot} image index`);
      }

      previousPublicId = items[index]?.publicId || "";
      template = await this.templateRepository.patchContentItemImage(
        slug,
        collection,
        index,
        uploaded.url,
        uploaded.publicId
      );
    } else {
      previousPublicId = findTemplateImage(existing.images || [], slot)?.publicId || "";
      template = await this.templateRepository.patchImageSlot(
        slug,
        slot,
        uploaded.url,
        uploaded.publicId
      );
    }

    if (!template) {
      throw new BadRequestError("Could not save image to template");
    }

    if (previousPublicId && previousPublicId !== uploaded.publicId && isManagedCloudinaryId(previousPublicId)) {
      await deleteCloudinaryImage(previousPublicId);
    }

    const [json] = await this.withThemes([template]);
    return json;
  }

  async selectTheme(slug: string, body: unknown) {
    return guard("Could not change theme", async () => {
      const normalized = slug.trim();
      const selectedThemeId = String(requestBody(body).selectedThemeId || "").trim();

      if (!normalized) {
        throw new BadRequestError("Template slug is required");
      }

      if (!selectedThemeId || !Types.ObjectId.isValid(selectedThemeId)) {
        throw new BadRequestError("A valid selectedThemeId is required");
      }

      const template = await this.templateRepository.findBySlug(normalized);

      if (!template) {
        throw new NotFoundError("Template not found");
      }

      const theme = await this.themeRepository.findById(selectedThemeId);

      if (!theme || String(theme.templateId) !== String(template._id)) {
        throw new BadRequestError("Theme does not belong to this template");
      }

      const updated = await this.templateRepository.updateSelectedTheme(
        String(template._id),
        selectedThemeId
      );
      const [json] = updated ? await this.withThemes([updated]) : [];
      return json;
    });
  }

  async updatePricing(slug: string, body: unknown) {
    return guard("Could not update pricing", async () => {
      const normalized = slug.trim();
      const fields = requestBody(body);

      if (!normalized) {
        throw new BadRequestError("Template slug is required");
      }

      const actualPrice = this.priceFrom(fields.actualPrice, "Actual price");
      const offerPrice = this.priceFrom(fields.offerPrice, "Offer price");

      if (offerPrice > actualPrice) {
        throw new BadRequestError("Offer price cannot be more than the actual price");
      }

      const template = await this.templateRepository.updateBySlug(normalized, { actualPrice, offerPrice });

      if (!template) {
        throw new NotFoundError("Template not found");
      }

      const [json] = await this.withThemes([template]);
      return json;
    });
  }

  async updateOrder(slug: string, body: unknown) {
    return guard("Could not update order", async () => {
      const normalized = slug.trim();
      const fields = requestBody(body);

      if (!normalized) {
        throw new BadRequestError("Template slug is required");
      }

      const sortOrder = this.orderFrom(fields.sortOrder);

      const template = await this.templateRepository.updateBySlug(normalized, { sortOrder });

      if (!template) {
        throw new NotFoundError("Template not found");
      }

      const [json] = await this.withThemes([template]);
      return json;
    });
  }

  private priceFrom(value: unknown, label: string) {
    const price = Number(value);

    if (value === "" || value === null || value === undefined || !Number.isInteger(price) || price < 0) {
      throw new BadRequestError(`${label} must be a whole number of rupees`);
    }

    return price;
  }

  private orderFrom(value: unknown) {
    const order = Number(value);

    if (value === "" || value === null || value === undefined || !Number.isInteger(order) || order < 0) {
      throw new BadRequestError("Order must be a whole number of 0 or more");
    }

    return order;
  }

  private async withThemes(templates: ITemplate[]) {
    const ensured: ITemplate[] = [];

    for (const template of templates) {
      ensured.push(await this.themeRepository.ensureForTemplate(template));
    }

    const grouped = groupThemes(await this.themeRepository.findAll());

    return ensured.map((template) =>
      toTemplateJson(template, grouped.get(String(template._id)) || [])
    );
  }
}
