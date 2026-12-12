/** Event date rules — keep in sync with client/src/lib/event-date.ts */

export const EVENT_DATE_MAX_MONTHS = 6;

export const EVENT_DATE_TOO_SOON_MESSAGE =
  "Event date must be after today. The earliest you can choose is tomorrow.";

export const EVENT_DATE_TOO_LATE_MESSAGE =
  "Event date must be within 6 months of when this invitation was created.";

export type EventDateOptions = {
  now?: Date;
  /** Invitation createdAt — the 6-month window starts from this day. Defaults to now. */
  createdAt?: Date | string | null;
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toLocalDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function resolveCreatedAt(createdAt: EventDateOptions["createdAt"], now: Date) {
  if (!createdAt) {
    return now;
  }

  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  return Number.isNaN(date.getTime()) ? now : date;
}

export function earliestEventDateKey(now = new Date()) {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return toLocalDateKey(tomorrow);
}

export function latestEventDateKey(createdAt: Date | string | null | undefined = new Date()) {
  const base = resolveCreatedAt(createdAt, new Date());
  const latest = new Date(base.getFullYear(), base.getMonth() + EVENT_DATE_MAX_MONTHS, base.getDate());
  return toLocalDateKey(latest);
}

/** True when the chosen calendar day is tomorrow or later and within 6 months of createdAt. */
export function isEventDateAllowed(value: string, options: EventDateOptions = {}) {
  if (!value) {
    return false;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return false;
  }

  const now = options.now ?? new Date();
  const createdAt = resolveCreatedAt(options.createdAt, now);
  const key = toLocalDateKey(date);

  return key >= earliestEventDateKey(now) && key <= latestEventDateKey(createdAt);
}

export function eventDateError(value: string, options: EventDateOptions = {}) {
  if (!value) {
    return EVENT_DATE_TOO_SOON_MESSAGE;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return EVENT_DATE_TOO_SOON_MESSAGE;
  }

  const now = options.now ?? new Date();
  const createdAt = resolveCreatedAt(options.createdAt, now);
  const key = toLocalDateKey(date);

  if (key < earliestEventDateKey(now)) {
    return EVENT_DATE_TOO_SOON_MESSAGE;
  }

  if (key > latestEventDateKey(createdAt)) {
    return EVENT_DATE_TOO_LATE_MESSAGE;
  }

  return "";
}
