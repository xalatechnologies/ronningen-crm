export const PORTAL_INVITE_TTL_DAYS = 14;

export type PortalInviteState = "pending" | "accepted" | "revoked" | "expired";

export type PortalAccountRow = {
  id: string;
  organization_id: string;
  booking_id: string;
  customer_id: string;
  email: string;
  user_id: string | null;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
};

/** The instant the Oslo calendar day `date` (YYYY-MM-DD) ends, i.e. 00:00 Oslo time the next day. */
export function endOfOsloDay(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const utcGuess = Date.UTC(y, m - 1, d + 1);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Oslo",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(new Date(utcGuess))
      .map((p) => [p.type, p.value]),
  );
  const osloAsUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(utcGuess - (osloAsUtc - utcGuess));
}

/**
 * An invitation stays open until the event day is over (the last day for a multi-day booking),
 * but never less than PORTAL_INVITE_TTL_DAYS, so a near or past event still gets time to accept.
 * Without an event date it is PORTAL_INVITE_TTL_DAYS.
 */
export function portalInviteExpiry(
  event: { eventDate: string | null; eventEndDate?: string | null } | null,
  now: Date = new Date(),
): string {
  const minimum = now.getTime() + PORTAL_INVITE_TTL_DAYS * 86_400_000;
  const lastDay = event?.eventEndDate || event?.eventDate;
  const eventEnd = lastDay ? endOfOsloDay(lastDay).getTime() : 0;
  return new Date(Math.max(minimum, eventEnd)).toISOString();
}

export function portalInviteState(
  row: Pick<PortalAccountRow, "accepted_at" | "revoked_at" | "expires_at">,
  now: Date = new Date(),
): PortalInviteState {
  if (row.accepted_at) return "accepted";
  if (row.revoked_at) return "revoked";
  if (new Date(row.expires_at).getTime() <= now.getTime()) return "expired";
  return "pending";
}

/** A portal invitation is only sent for an org that switched the portal on, and only automatically if asked. */
export function shouldAutoInvite(org: { portal_enabled: boolean; portal_auto_invite: boolean }): boolean {
  return org.portal_enabled && org.portal_auto_invite;
}

export type PortalInviteListRow = Pick<PortalAccountRow, "booking_id" | "accepted_at" | "revoked_at" | "expires_at"> & {
  created_at: string;
};

/** Newest non-revoked invitation per booking, as its state. A booking with no such invitation is not in the result. */
export function portalInviteStatesByBooking(
  rows: readonly PortalInviteListRow[],
  now: Date = new Date(),
): Map<string, PortalInviteState> {
  const newest = new Map<string, PortalInviteListRow>();
  for (const row of rows) {
    if (row.revoked_at) continue;
    const current = newest.get(row.booking_id);
    if (!current || row.created_at > current.created_at) newest.set(row.booking_id, row);
  }
  return new Map([...newest].map(([bookingId, row]) => [bookingId, portalInviteState(row, now)]));
}
