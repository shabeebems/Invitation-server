import {
  DEFAULT_ACTUAL_PRICE,
  DEFAULT_OFFER_PRICE,
  ITemplate,
} from "../models/template.model";
import { IOrder } from "../models/order.model";
import { ITheme } from "../models/theme.model";
import { IWork } from "../models/work.model";
import { toThemeJson } from "./theme.mapper";
import {
  categoryFrom,
  selectedThemeFrom,
  serializeInvitationContent,
} from "./invitation-content";

function templateFrom(work: IWork) {
  const template = work.templateId as unknown;

  if (template && typeof template === "object" && "name" in template) {
    const populated = template as ITemplate;
    return {
      templateId: String(populated._id),
      templateName: populated.name,
      templateSlug: populated.slug,
      actualPrice: populated.actualPrice ?? DEFAULT_ACTUAL_PRICE,
      offerPrice: populated.offerPrice ?? DEFAULT_OFFER_PRICE,
    };
  }

  return {
    templateId: String(work.templateId || ""),
    templateName: "",
    templateSlug: "",
    actualPrice: DEFAULT_ACTUAL_PRICE,
    offerPrice: DEFAULT_OFFER_PRICE,
  };
}

function rupeesFromOrder(work: IWork): number | null {
  const order = work.orderId as unknown;
  if (order && typeof order === "object" && "amount" in order) {
    const paise = Number((order as IOrder).amount);
    if (Number.isFinite(paise) && paise >= 0) {
      return Math.round(paise / 100);
    }
  }
  return null;
}

function paidAmountFrom(work: IWork): number | null {
  if (typeof work.paidAmount === "number" && Number.isFinite(work.paidAmount) && work.paidAmount >= 0) {
    return Math.round(work.paidAmount);
  }
  return rupeesFromOrder(work);
}

export function toWorkJson(work: IWork, themes: ITheme[] = []) {
  const category = categoryFrom(work);
  const template = templateFrom(work);
  const selectedTheme = selectedThemeFrom(work);

  const paymentStatus = work.paymentStatus === "paid" ? "paid" : "unpaid";
  const isLive = paymentStatus === "paid";
  const paidAmount = isLive ? paidAmountFrom(work) : null;

  return {
    id: String(work._id),
    slug: work.slug,
    name: work.name,
    description: work.description,
    isActive: work.isActive,
    paymentStatus,
    // Always derive from payment — never trust a stale isPublished default.
    isPublished: isLive,
    publishedAt: isLive ? work.publishedAt || null : null,
    paidAmount,
    actualPrice: template.actualPrice,
    offerPrice: template.offerPrice,
    source: "work" as const,
    userId:
      work.userId && typeof work.userId === "object" && "_id" in work.userId
        ? String((work.userId as { _id: unknown })._id)
        : String(work.userId || ""),
    images: (work.images || []).map((image) => ({
      slot: image.slot,
      url: image.url || "",
      publicId: image.publicId || "",
    })),
    content: serializeInvitationContent(work.content, category.categoryName),
    createdAt: work.createdAt,
    updatedAt: work.updatedAt,
    themes: themes.map(toThemeJson),
    ...category,
    templateId: template.templateId,
    templateName: template.templateName,
    templateSlug: template.templateSlug,
    ...selectedTheme,
  };
}
