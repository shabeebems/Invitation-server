import { Types } from "mongoose";
import { IWork } from "../../models/work.model";
import { ITemplateContent, ITemplateImage } from "../../models/template.model";

export type WorkInput = {
  /** Pre-allocated id used when atomically claiming a paid order first. */
  _id?: Types.ObjectId;
  slug: string;
  name: string;
  description?: string;
  userId?: string | Types.ObjectId | null;
  categoryId: string | Types.ObjectId;
  templateId: string | Types.ObjectId;
  selectedThemeId?: string | Types.ObjectId | null;
  isActive?: boolean;
  paymentStatus?: "unpaid" | "paid";
  paidAmount?: number | null;
  orderId?: Types.ObjectId | null;
  isPublished?: boolean;
  publishedAt?: Date | null;
  images?: ITemplateImage[];
  content?: Partial<ITemplateContent>;
};

export type WorkUpdate = {
  name?: string;
  paymentStatus?: "unpaid" | "paid";
  paidAmount?: number | null;
  orderId?: Types.ObjectId | null;
  isPublished?: boolean;
  publishedAt?: Date | null;
  content?: Partial<ITemplateContent>;
  selectedThemeId?: string | Types.ObjectId;
  images?: ITemplateImage[];
};

export default interface IWorkRepository {
  findAll(): Promise<IWork[]>;
  findByUserId(userId: string): Promise<IWork[]>;
  findBySlug(slug: string): Promise<IWork | null>;
  findById(id: string): Promise<IWork | null>;
  slugExists(slug: string): Promise<boolean>;
  create(data: WorkInput): Promise<IWork>;
  updateBySlug(slug: string, data: WorkUpdate): Promise<IWork | null>;
  /** Atomically set one top-level image slot without replacing the whole images array. */
  patchImageSlot(
    slug: string,
    slot: string,
    url: string,
    publicId: string
  ): Promise<IWork | null>;
  /** Atomically set url/publicId on one gallery / loveStory / program item. */
  patchContentItemImage(
    slug: string,
    collection: "galleryItems" | "loveStoryItems" | "programItems",
    index: number,
    url: string,
    publicId: string
  ): Promise<IWork | null>;
  updateSelectedTheme(id: string, selectedThemeId: string): Promise<IWork | null>;
  /** Atomically marks the "invitation is live" email as owned by the caller; false if already sent or claimed. */
  claimPublishedNotice(id: string): Promise<boolean>;
  releasePublishedNotice(id: string): Promise<void>;
}
