import { toTemplateJson } from "../../mappers/template.mapper";
import { Request } from "express";

export type TemplateJson = ReturnType<typeof toTemplateJson>;

export default interface ITemplateService {
  list(options?: { includeInactive?: boolean }): Promise<TemplateJson[]>;
  show(slug: string, options?: { includeInactive?: boolean }): Promise<TemplateJson>;
  update(slug: string, body: unknown, file?: Request["file"]): Promise<TemplateJson | undefined>;
  selectTheme(slug: string, body: unknown): Promise<TemplateJson | undefined>;
  updatePricing(slug: string, body: unknown): Promise<TemplateJson | undefined>;
  updateOrder(slug: string, body: unknown): Promise<TemplateJson | undefined>;
}
