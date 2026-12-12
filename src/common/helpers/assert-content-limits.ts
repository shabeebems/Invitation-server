import { BadRequestError } from "../errors";
import type { ITemplateContent } from "../../models/template.model";
import { clampTemplateContent, findContentLimitViolations } from "./content-limits";
import { eventDateError } from "./event-date";

/**
 * Reject oversized text / invalid *new* event dates, then return a clamped copy.
 * Pass `previous` on updates so an already-saved past date is not blocked when
 * uploading photos or editing unrelated fields.
 * Pass `createdAt` so the 6-month window is measured from invitation creation.
 */
export function assertAndClampContent(
  content: Partial<ITemplateContent>,
  previous?: Partial<ITemplateContent> | null,
  options?: { createdAt?: Date | string | null }
): Partial<ITemplateContent> {
  const violations = findContentLimitViolations(content);

  if (violations.length) {
    const preview = violations.slice(0, 6).join(", ");
    const more = violations.length > 6 ? ` (+${violations.length - 6} more)` : "";
    throw new BadRequestError(`Some text fields are too long: ${preview}${more}`);
  }

  const dateOptions = { createdAt: options?.createdAt };

  if (typeof content.eventDateIso === "string" && content.eventDateIso.trim()) {
    const unchanged = previous?.eventDateIso === content.eventDateIso;
    const error = unchanged ? "" : eventDateError(content.eventDateIso, dateOptions);
    if (error) {
      throw new BadRequestError(error);
    }
  }

  if (typeof content.eventEndIso === "string" && content.eventEndIso.trim()) {
    const unchanged = previous?.eventEndIso === content.eventEndIso;
    const error = unchanged ? "" : eventDateError(content.eventEndIso, dateOptions);
    if (error) {
      throw new BadRequestError(error);
    }
  }

  return clampTemplateContent(content);
}
