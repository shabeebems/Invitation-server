import "reflect-metadata";
import { injectable } from "inversify";
import { WorkModel, IWork } from "../../models/work.model";
import "../../models/theme.model";
import "../../models/category.model";
import "../../models/template.model";
import "../../models/order.model";
import IWorkRepository, { WorkInput, WorkUpdate } from "../interfaces/work-repository.interface";

const populatePaths = [
  { path: "categoryId", select: "name" },
  { path: "templateId", select: "name slug offerPrice actualPrice" },
  { path: "selectedThemeId", select: "title" },
  { path: "orderId", select: "amount" },
] as const;

@injectable()
export default class WorkRepository implements IWorkRepository {
  async findAll(): Promise<IWork[]> {
    return WorkModel.find()
      .populate([...populatePaths])
      .sort({ createdAt: -1 });
  }

  async findByUserId(userId: string): Promise<IWork[]> {
    return WorkModel.find({ userId })
      .populate([...populatePaths])
      .sort({ createdAt: -1 });
  }

  async findBySlug(slug: string): Promise<IWork | null> {
    return WorkModel.findOne({ slug: slug.toLowerCase() }).populate([...populatePaths]);
  }

  async findById(id: string): Promise<IWork | null> {
    return WorkModel.findById(id).populate([...populatePaths]);
  }

  async slugExists(slug: string): Promise<boolean> {
    const existing = await WorkModel.exists({ slug: slug.toLowerCase() });
    return Boolean(existing);
  }

  async create(data: WorkInput): Promise<IWork> {
    const created = await WorkModel.create({
      ...(data._id ? { _id: data._id } : {}),
      slug: data.slug,
      name: data.name,
      description: data.description || "",
      userId: data.userId || null,
      categoryId: data.categoryId,
      templateId: data.templateId,
      selectedThemeId: data.selectedThemeId || null,
      isActive: data.isActive ?? true,
      paymentStatus: data.paymentStatus || "unpaid",
      paidAmount: data.paidAmount ?? null,
      orderId: data.orderId || null,
      isPublished: data.isPublished ?? (data.paymentStatus === "paid"),
      publishedAt: data.publishedAt || (data.paymentStatus === "paid" ? new Date() : null),
      images: data.images || [],
      content: data.content || {},
    });

    return created.populate([...populatePaths]);
  }

  async updateBySlug(slug: string, data: WorkUpdate): Promise<IWork | null> {
    const update: Record<string, unknown> = {};

    if (data.name !== undefined) {
      update.name = data.name;
    }

    if (data.content) {
      update.content = data.content;
    }

    if (data.images) {
      update.images = data.images;
    }

    if (data.selectedThemeId !== undefined) {
      update.selectedThemeId = data.selectedThemeId;
    }

    return WorkModel.findOneAndUpdate(
      { slug: slug.toLowerCase() },
      { $set: update },
      { new: true, runValidators: true }
    ).populate([...populatePaths]);
  }

  async patchImageSlot(
    slug: string,
    slot: string,
    url: string,
    publicId: string
  ): Promise<IWork | null> {
    const normalized = slug.toLowerCase();
    const updated = await WorkModel.findOneAndUpdate(
      { slug: normalized, "images.slot": slot },
      { $set: { "images.$.url": url, "images.$.publicId": publicId } },
      { new: true, runValidators: true }
    ).populate([...populatePaths]);

    if (updated) {
      return updated;
    }

    return WorkModel.findOneAndUpdate(
      { slug: normalized },
      { $push: { images: { slot, url, publicId } } },
      { new: true, runValidators: true }
    ).populate([...populatePaths]);
  }

  async patchContentItemImage(
    slug: string,
    collection: "galleryItems" | "loveStoryItems" | "programItems",
    index: number,
    url: string,
    publicId: string
  ): Promise<IWork | null> {
    const path = `content.${collection}.${index}`;
    return WorkModel.findOneAndUpdate(
      { slug: slug.toLowerCase(), [path]: { $exists: true } },
      {
        $set: {
          [`${path}.url`]: url,
          [`${path}.publicId`]: publicId,
        },
      },
      { new: true, runValidators: true }
    ).populate([...populatePaths]);
  }

  async updateSelectedTheme(id: string, selectedThemeId: string): Promise<IWork | null> {
    return WorkModel.findByIdAndUpdate(
      id,
      { selectedThemeId },
      { new: true, runValidators: true }
    ).populate([...populatePaths]);
  }

  async claimPublishedNotice(id: string): Promise<boolean> {
    const result = await WorkModel.updateOne(
      { _id: id, isPublished: true, publishedNoticeAt: null },
      { $set: { publishedNoticeAt: new Date() } }
    );
    return result.modifiedCount === 1;
  }

  async releasePublishedNotice(id: string): Promise<void> {
    await WorkModel.updateOne({ _id: id }, { $set: { publishedNoticeAt: null } });
  }
}
