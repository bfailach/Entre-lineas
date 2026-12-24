const DEFAULT_DAYS = 90;

/**
 * SUPPORT_RETENTION_DAYS: days a conversation is kept after its last message,
 * from 1 to 3650. Empty or not a whole number in that range: 90. The privacy
 * topic tells readers this same number.
 */
export function retentionDays(): number {
  const raw = (process.env.SUPPORT_RETENTION_DAYS ?? "").trim();
  const days = /^\d+$/.test(raw) ? Number(raw) : NaN;
  return days >= 1 && days <= 3650 ? days : DEFAULT_DAYS;
}
