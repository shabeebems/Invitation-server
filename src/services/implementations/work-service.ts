import { Request } from "express";
import { inject, injectable } from "inversify";
import { Types } from "mongoose";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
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
import {
  deleteCloudinaryImage,
  isWorkCloudinaryId,
  uploadWorkImage,
} from "../../config/cloudinary";
import TYPES from "../../constants/types";
import { toWorkJson } from "../../mappers/work.mapper";
import {
  ITemplate,
  ITemplateContent,
  compactTemplateContent,
  contentFamilyFromCategory,
  droppedProgramPhotoIds,
  findTemplateImage,
  isListingImageSlot,
  restoreProgramPhotos,
} from "../../models/template.model";
import { IWork } from "../../models/work.model";
import type ICategoryRepository from "../../repositories/interfaces/category-repository.interface";
import type ITemplateRepository from "../../repositories/interfaces/template-repository.interface";
import type IOrderRepository from "../../repositories/interfaces/order-repository.interface";
import type IThemeRepository from "../../repositories/interfaces/theme-repository.interface";
import type IWorkRepository from "../../repositories/interfaces/work-repository.interface";
import type INotificationService from "../interfaces/notification-service.interface";
import IWorkService, { WorkActor } from "../interfaces/work-service.interface";

const RESERVED_SLUGS = new Set([
  "admin",
  "account",
  "api",
  "categories",
  "dashboard",
  "forgot-password",
  "login",
  "preview",
  "privacy",
  "profile",
  "published",
  "qa-countdown",
  "refund",
  "reset-password",
  "signup",
  "templates",
  "terms",
  "use",
  "user",
  "users",
  "invitations",
  "verify-email",
  "works",
]);

@injectable()
export default class WorkService implements IWorkService {
  constructor(
    @inject(TYPES.IWorkRepository) private readonly workRepository: IWorkRepository,
    @inject(TYPES.ITemplateRepository) private readonly templateRepository: ITemplateRepository,
    @inject(TYPES.ICategoryRepository) private readonly categoryRepository: ICategoryRepository,
    @inject(TYPES.IThemeRepository) private readonly themeRepository: IThemeRepository,
    @inject(TYPES.IOrderRepository) private readonly orderRepository: IOrderRepository,
    @inject(TYPES.INotificationService) private readonly notifications: INotificationService
  ) {}

  async list(actor: WorkActor) {
    return guard("Could not load works", async () => {
      const works =
        actor.role === "admin"
          ? await this.workRepository.findAll()
          : await this.workRepository.findByUserId(actor.userId);

      return this.withThemes(works);
    });
  }

  async show(slug: string, actor?: WorkActor | null) {
    return guard("Could not load work", async () => {
      const normalized = slug.trim();

      if (!normalized) {
        throw new BadRequestError("Work slug is required");
      }

      const work = await this.workRepository.findBySlug(normalized);

      if (!work) {
        throw new NotFoundError("Work not found");
      }

      // Guests only see paid/live invitations. Owners and admins may open unpaid drafts.
      // Prefer paymentStatus — schema historically defaulted isPublished to true.
      const isLive = work.paymentStatus === "paid";
      const canPreviewDraft =
        actor?.role === "admin" || (Boolean(actor?.userId) && this.idOf(work.userId) === actor?.userId);

      if (!isLive && !canPreviewDraft) {
        throw new NotFoundError("Work not found");
      }

      const [json] = await this.withThemes([work]);
      return json;
    });
  }

  async create(body: unknown, userId: string) {
    return guard("Could not create work", async () => {
      const fields = requestBody(body);
      const categoryId = String(fields.categoryId || "").trim();
      const templateId = String(fields.templateId || "").trim();
      const name = String(fields.name || "").trim();

      if (!name) {
        throw new BadRequestError("Name is required");
      }

      if (!Types.ObjectId.isValid(categoryId) || !Types.ObjectId.isValid(templateId)) {
        throw new BadRequestError("A valid category and template are required");
      }

      const category = await this.categoryRepository.findById(categoryId);

      if (!category) {
        throw new NotFoundError("Category not found");
      }

      if (!category.isActive) {
        throw new BadRequestError("This category is no longer available");
      }

      const template = await this.templateRepository.findById(templateId);

      if (!template) {
        throw new NotFoundError("Template not found");
      }

      if (!template.isActive) {
        throw new BadRequestError("This template is no longer available");
      }

      if (this.idOf(template.categoryId) !== categoryId) {
        throw new BadRequestError("Template does not belong to this category");
      }

      const orderId = String(fields.orderId || "").trim();
      let paymentStatus: "unpaid" | "paid" = "unpaid";
      let linkedOrderId: Types.ObjectId | null = null;
      let claimedWorkId: Types.ObjectId | undefined;
      let paidAmount: number | null = null;

      if (orderId) {
        if (!Types.ObjectId.isValid(orderId)) {
          throw new BadRequestError("A valid payment order is required");
        }

        const order = await this.orderRepository.findById(orderId);

        if (!order || this.idOf(order.userId) !== userId) {
          throw new ForbiddenError("Not authorized to use this payment");
        }

        if (order.status !== "PAID") {
          throw new BadRequestError("Payment is not complete");
        }

        if (this.idOf(order.templateId) !== templateId) {
          throw new BadRequestError("Payment is for a different template");
        }

        // Idempotent retry: payment already fulfilled → return that invitation.
        if (order.workId) {
          const existing = await this.workRepository.findById(this.idOf(order.workId));
          if (existing && this.idOf(existing.userId) === userId) {
            // Heal if mark-paid succeeded earlier but work publish did not.
            const charged = Math.round(Number(order.amount || 0) / 100);
            if (existing.paymentStatus !== "paid") {
              existing.paymentStatus = "paid";
              existing.isPublished = true;
              existing.paidAmount = charged;
              existing.orderId = order._id as Types.ObjectId;
              existing.publishedAt = existing.publishedAt || new Date();
              await existing.save();
              void this.notifications.invitationPublished(String(existing._id));
            } else if (existing.paidAmount == null) {
              existing.paidAmount = charged;
              await existing.save();
            }
            const [json] = await this.withThemes([existing]);
            return json;
          }
          throw new BadRequestError("This payment is already linked to an invitation");
        }

        claimedWorkId = new Types.ObjectId();
        const claimed = await this.orderRepository.claimUnlinkedPaidOrder({
          orderId,
          userId,
          templateId,
          workId: claimedWorkId,
        });

        if (!claimed) {
          const latest = await this.orderRepository.findById(orderId);
          if (latest?.workId) {
            const existing = await this.workRepository.findById(this.idOf(latest.workId));
            if (existing && this.idOf(existing.userId) === userId) {
              const [json] = await this.withThemes([existing]);
              return json;
            }
          }
          throw new BadRequestError("This payment could not be claimed for a new invitation");
        }

        paymentStatus = "paid";
        linkedOrderId = order._id as Types.ObjectId;
        paidAmount = Math.round(Number(order.amount || 0) / 100);
      }

      const snapshot = await this.snapshotFromTemplate(template);
      const family = contentFamilyFromCategory(category.name);
      const details = assertAndClampContent(parseTemplateContent(fields.details ?? fields.content), null, {
        createdAt: new Date(),
      });
      const slug = await this.uniqueWorkSlug(name);
      const selectedThemeId = await this.themeForTemplate(
        templateId,
        String(fields.selectedThemeId || "").trim() ||
          (template.selectedThemeId ? this.idOf(template.selectedThemeId) : "")
      );

      const mergedContent = { ...snapshot.content, ...details };
      if (Array.isArray(mergedContent.enabledSections) || Array.isArray(details.enabledSections)) {
        mergedContent.enabledSections = clampEnabledSections(
          familyFromTemplateSlug(template.slug),
          mergedContent.enabledSections
        );
      } else {
        mergedContent.enabledSections = clampEnabledSections(
          familyFromTemplateSlug(template.slug),
          undefined
        );
      }

      let work;
      try {
        work = await this.workRepository.create({
          ...(claimedWorkId ? { _id: claimedWorkId } : {}),
          slug,
          name,
          description: template.description,
          userId,
          categoryId,
          templateId,
          selectedThemeId,
          paymentStatus,
          paidAmount,
          orderId: linkedOrderId,
          isPublished: paymentStatus === "paid",
          publishedAt: paymentStatus === "paid" ? new Date() : null,
          images: snapshot.images,
          content: compactTemplateContent(mergedContent, family) as ITemplateContent,
        });
      } catch (error) {
        if (linkedOrderId && claimedWorkId) {
          await this.orderRepository.releaseWorkClaim(String(linkedOrderId), claimedWorkId);
        }
        throw error;
      }

      if (linkedOrderId) {
        void this.notifications.invitationPublished(String(work._id));
      }

      const [json] = await this.withThemes([work]);
      return json;
    });
  }

  async update(slug: string, body: unknown, actor: WorkActor, file?: Request["file"]) {
    return guard("Could not update work", async () => {
      const normalized = slug.trim();

      if (!normalized) {
        throw new BadRequestError("Work slug is required");
      }

      const existing = await this.workRepository.findBySlug(normalized);

      if (!existing) {
        throw new NotFoundError("Work not found");
      }

      this.assertCanMutate(existing, actor);

      const fields = requestBody(body);

      // Image upload: patch only that slot/index — never overwrite the rest of the doc.
      if (file) {
        return this.updateWorkImage(existing, normalized, fields, file);
      }

      const currentContent = JSON.parse(JSON.stringify(existing.content || {})) as ITemplateContent;
      const patch = assertAndClampContent(parseTemplateContent(fields.content), currentContent, {
        createdAt: existing.createdAt,
      });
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
          if (item.publicId && !nextIds.has(item.publicId)) {
            await this.deleteWorkAsset(item.publicId);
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
          if (item.publicId && !nextIds.has(item.publicId)) {
            await this.deleteWorkAsset(item.publicId);
          }
        }
      }

      if (Array.isArray(patch.enabledSections)) {
        const template = existing.templateId
          ? await this.templateRepository.findById(this.idOf(existing.templateId))
          : null;
        content.enabledSections = clampEnabledSections(
          familyFromTemplateSlug(template?.slug || ""),
          patch.enabledSections
        );
      }

      if (patch.programItems) {
        for (const id of droppedProgramPhotoIds(content.programItems, currentContent.programItems)) {
          await this.deleteWorkAsset(id);
        }
      }

      const payload = {
        content: compactTemplateContent(
          content,
          contentFamilyFromCategory(categoryNameFrom(existing))
        ) as ITemplateContent,
      };

      const work = await this.workRepository.updateBySlug(normalized, payload);
      const [json] = work ? await this.withThemes([work]) : [];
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
      return await uploadWorkImage(file);
    } catch (error) {
      const message =
        error && typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message || "")
          : "";
      // Cloudinary Free plan: max 10MB / 25MP — surface that clearly.
      const friendly =
        /file size too large/i.test(message)
          ? "Photo is too large for upload (max 10MB). Try a smaller image."
          : message;
      console.error("[work.upload]", friendly || error);
      throw new BadRequestError(friendly || "Could not upload image to storage");
    }
  }

  /** Upload one photo and atomically write only that slot / content index. */
  private async updateWorkImage(
    existing: IWork,
    slug: string,
    fields: Record<string, unknown>,
    file: NonNullable<Request["file"]>
  ) {
    const uploaded = await this.uploadOrThrow(file);
    const slot = this.fieldString(fields, "imageSlot") || "hero";
    const content = (existing.content || {}) as ITemplateContent;

    let previousPublicId = "";
    let work: IWork | null = null;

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
      work = await this.workRepository.patchContentItemImage(
        slug,
        collection,
        index,
        uploaded.url,
        uploaded.publicId
      );
    } else {
      previousPublicId = findTemplateImage(existing.images || [], slot)?.publicId || "";
      work = await this.workRepository.patchImageSlot(slug, slot, uploaded.url, uploaded.publicId);
    }

    if (!work) {
      throw new BadRequestError("Could not save image to invitation");
    }

    if (previousPublicId && previousPublicId !== uploaded.publicId) {
      await this.deleteWorkAsset(previousPublicId);
    }

    const [json] = await this.withThemes([work]);
    return json;
  }

  async selectTheme(slug: string, body: unknown, actor: WorkActor) {
    return guard("Could not change theme", async () => {
      const normalized = slug.trim();
      const selectedThemeId = String(requestBody(body).selectedThemeId || "").trim();

      if (!normalized) {
        throw new BadRequestError("Work slug is required");
      }

      if (!selectedThemeId || !Types.ObjectId.isValid(selectedThemeId)) {
        throw new BadRequestError("A valid selectedThemeId is required");
      }

      const work = await this.workRepository.findBySlug(normalized);

      if (!work) {
        throw new NotFoundError("Work not found");
      }

      this.assertCanMutate(work, actor);

      const theme = await this.themeRepository.findById(selectedThemeId);

      if (!theme || String(theme.templateId) !== this.idOf(work.templateId)) {
        throw new BadRequestError("Theme does not belong to this work's template");
      }

      const updated = await this.workRepository.updateSelectedTheme(String(work._id), selectedThemeId);
      const [json] = updated ? await this.withThemes([updated]) : [];
      return json;
    });
  }

  private async themeForTemplate(templateId: string, selectedThemeId: string) {
    if (!selectedThemeId) {
      return null;
    }

    if (!Types.ObjectId.isValid(selectedThemeId)) {
      throw new BadRequestError("A valid theme is required");
    }

    const theme = await this.themeRepository.findById(selectedThemeId);

    if (!theme || this.idOf(theme.templateId) !== templateId) {
      throw new BadRequestError("Theme does not belong to this template");
    }

    return selectedThemeId;
  }

  private assertCanMutate(work: IWork, actor: WorkActor) {
    if (actor.role === "admin") {
      return;
    }

    if (this.idOf(work.userId) !== actor.userId) {
      throw new ForbiddenError("You can only edit your own invitations");
    }
  }

  private async withThemes(works: IWork[]) {
    const grouped = groupThemes(await this.themeRepository.findAll());

    return works.map((work) => toWorkJson(work, grouped.get(this.idOf(work.templateId)) || []));
  }

  private idOf(ref: unknown): string {
    if (ref && typeof ref === "object" && "_id" in ref) {
      return String((ref as { _id: unknown })._id);
    }

    return String(ref || "");
  }

  /**
   * Copy template media by reference (same Cloudinary URL/publicId).
   * New Cloudinary uploads only happen when the user replaces a photo on the work.
   * deleteWorkAsset already skips non-work publicIds, so shared template assets stay safe.
   */
  private snapshotFromTemplate(template: ITemplate) {
    const images = (template.images || [])
      .filter((image) => !isListingImageSlot(image.slot))
      .map((image) => ({
        slot: image.slot,
        url: image.url || "",
        publicId: image.publicId || "",
      }));

    const content = JSON.parse(JSON.stringify(template.content || {})) as ITemplateContent;

    if (Array.isArray(content.galleryItems)) {
      content.galleryItems = content.galleryItems.map((item) => ({
        ...item,
        url: item.url || "",
        publicId: item.publicId || "",
      }));
    }

    if (Array.isArray(content.programItems)) {
      content.programItems = content.programItems.map((item) =>
        item.url
          ? { ...item, url: item.url, publicId: item.publicId || "" }
          : item
      );
    }

    if (Array.isArray(content.loveStoryItems)) {
      content.loveStoryItems = content.loveStoryItems.map((item) => ({
        ...item,
        url: item.url || "",
        publicId: item.publicId || "",
      }));
    }

    return { images, content };
  }

  private slugFromName(name: string) {
    return name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  private async slugIsTaken(slug: string) {
    return RESERVED_SLUGS.has(slug) || this.workRepository.slugExists(slug);
  }

  private async uniqueWorkSlug(name: string) {
    const base = this.slugFromName(name) || "work";

    if (!(await this.slugIsTaken(base))) {
      return base;
    }

    for (let suffix = 2; suffix < 1000; suffix += 1) {
      const slug = `${base}${suffix}`;
      if (!(await this.slugIsTaken(slug))) {
        return slug;
      }
    }

    return `${base}${Date.now()}`;
  }

  private async deleteWorkAsset(publicId?: string) {
    // Only remove work-owned assets so shared template media stays available.
    if (isWorkCloudinaryId(publicId)) {
      await deleteCloudinaryImage(publicId);
    }
  }
}
