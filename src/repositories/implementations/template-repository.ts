import "reflect-metadata";
import { injectable } from "inversify";
import { TemplateModel, ITemplate } from "../../models/template.model";
import "../../models/theme.model";
import ITemplateRepository, {
  TemplateInput,
  TemplateUpdate,
} from "../interfaces/template-repository.interface";

@injectable()
export default class TemplateRepository implements ITemplateRepository {
  async findAll(): Promise<ITemplate[]> {
    return TemplateModel.find()
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title")
      .sort({ sortOrder: 1, createdAt: -1 });
  }

  async findActive(): Promise<ITemplate[]> {
    return TemplateModel.find({ isActive: true })
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title")
      .sort({ sortOrder: 1, createdAt: -1 });
  }

  async findBySlug(slug: string): Promise<ITemplate | null> {
    return TemplateModel.findOne({ slug: slug.toLowerCase() })
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title");
  }

  async findById(id: string): Promise<ITemplate | null> {
    return TemplateModel.findById(id)
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title");
  }

  async create(data: TemplateInput): Promise<ITemplate> {
    const created = await TemplateModel.create({
      slug: data.slug,
      name: data.name,
      description: data.description || "",
      categoryId: data.categoryId,
      isActive: data.isActive ?? true,
      images: data.images || [],
      content: data.content || {},
    });

    return created.populate([{ path: "categoryId", select: "name" }, { path: "selectedThemeId", select: "title" }]);
  }

  async upsertBySlug(data: TemplateInput): Promise<ITemplate> {
    const $set: Record<string, unknown> = {
      slug: data.slug.toLowerCase(),
      name: data.name,
      description: data.description || "",
      categoryId: data.categoryId,
      isActive: data.isActive ?? true,
      content: data.content || {},
    };

    // Only overwrite images when the caller passes them; otherwise keep DB values
    // so editor/Cloudinary uploads stay editable across re-seeds.
    const update: Record<string, unknown> = { $set };
    if (data.images !== undefined) {
      $set.images = data.images;
    } else {
      update.$setOnInsert = { images: [] };
    }

    const template = await TemplateModel.findOneAndUpdate(
      { slug: data.slug.toLowerCase() },
      update,
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    return template.populate([{ path: "categoryId", select: "name" }, { path: "selectedThemeId", select: "title" }]);
  }

  async updateBySlug(slug: string, data: TemplateUpdate): Promise<ITemplate | null> {
    const update: Record<string, unknown> = {};

    if (data.content) {
      update.content = data.content;
    }

    if (data.images) {
      update.images = data.images;
    }

    if (data.selectedThemeId !== undefined) {
      update.selectedThemeId = data.selectedThemeId;
    }

    if (data.sortOrder !== undefined) {
      update.sortOrder = data.sortOrder;
    }

    if (data.actualPrice !== undefined) {
      update.actualPrice = data.actualPrice;
    }

    if (data.offerPrice !== undefined) {
      update.offerPrice = data.offerPrice;
    }

    return TemplateModel.findOneAndUpdate(
      { slug: slug.toLowerCase() },
      { $set: update },
      { new: true, runValidators: true }
    )
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title");
  }

  async patchImageSlot(
    slug: string,
    slot: string,
    url: string,
    publicId: string
  ): Promise<ITemplate | null> {
    const normalized = slug.toLowerCase();

    const updated = await TemplateModel.findOneAndUpdate(
      { slug: normalized, "images.slot": slot },
      { $set: { "images.$.url": url, "images.$.publicId": publicId } },
      { new: true, runValidators: true }
    )
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title");

    if (updated) {
      return updated;
    }

    return TemplateModel.findOneAndUpdate(
      { slug: normalized },
      { $push: { images: { slot, url, publicId } } },
      { new: true, runValidators: true }
    )
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title");
  }

  async patchContentItemImage(
    slug: string,
    collection: "galleryItems" | "loveStoryItems" | "programItems",
    index: number,
    url: string,
    publicId: string
  ): Promise<ITemplate | null> {
    const path = `content.${collection}.${index}`;
    return TemplateModel.findOneAndUpdate(
      { slug: slug.toLowerCase(), [path]: { $exists: true } },
      {
        $set: {
          [`${path}.url`]: url,
          [`${path}.publicId`]: publicId,
        },
      },
      { new: true, runValidators: true }
    )
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title");
  }

  async updateSelectedTheme(id: string, selectedThemeId: string): Promise<ITemplate | null> {
    return TemplateModel.findByIdAndUpdate(
      id,
      { selectedThemeId },
      { new: true, runValidators: true }
    )
      .populate("categoryId", "name")
      .populate("selectedThemeId", "title");
  }
}
