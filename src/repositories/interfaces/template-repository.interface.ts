import { Types } from "mongoose";
import { ITemplate, ITemplateContent, ITemplateImage } from "../../models/template.model";

export type TemplateInput = {
  slug: string;
  name: string;
  description?: string;
  categoryId: string | Types.ObjectId;
  isActive?: boolean;
  selectedThemeId?: string | Types.ObjectId | null;
  images?: ITemplateImage[];
  content?: Partial<ITemplateContent>;
};

export type TemplateUpdate = {
  content?: Partial<ITemplateContent>;
  selectedThemeId?: string | Types.ObjectId;
  images?: ITemplateImage[];
  sortOrder?: number;
  actualPrice?: number;
  offerPrice?: number;
};

export default interface ITemplateRepository {
  findAll(): Promise<ITemplate[]>;
  findActive(): Promise<ITemplate[]>;
  findBySlug(slug: string): Promise<ITemplate | null>;
  findById(id: string): Promise<ITemplate | null>;
  create(data: TemplateInput): Promise<ITemplate>;
  upsertBySlug(data: TemplateInput): Promise<ITemplate>;
  updateBySlug(slug: string, data: TemplateUpdate): Promise<ITemplate | null>;
  /** Atomically set one top-level image slot without replacing the whole images array. */
  patchImageSlot(
    slug: string,
    slot: string,
    url: string,
    publicId: string
  ): Promise<ITemplate | null>;
  /** Atomically set url/publicId on one gallery / loveStory / program item. */
  patchContentItemImage(
    slug: string,
    collection: "galleryItems" | "loveStoryItems" | "programItems",
    index: number,
    url: string,
    publicId: string
  ): Promise<ITemplate | null>;
  updateSelectedTheme(id: string, selectedThemeId: string): Promise<ITemplate | null>;
}
