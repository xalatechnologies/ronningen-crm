import { describe, expect, it } from "vitest";

import { endOfOsloDay, portalInviteExpiry, portalInviteState, portalInviteStatesByBooking, shouldAutoInvite } from "./rules";

const now = new Date("2026-11-12T10:00:00Z");
const future = "2026-11-20T00:00:00Z";
const past = "2026-11-01T00:00:00Z";

describe("portalInviteState", () => {
  it("is pending before expiry", () => {
    expect(portalInviteState({ accepted_at: null, revoked_at: null, expires_at: future }, now)).toBe("pending");
  });
  it("is expired at or after expiry", () => {
    expect(portalInviteState({ accepted_at: null, revoked_at: null, expires_at: past }, now)).toBe("expired");
  });
  it("accepted wins over revoked and expired", () => {
    expect(
      portalInviteState({ accepted_at: past, revoked_at: past, expires_at: past }, now),
    ).toBe("accepted");
  });
  it("revoked wins over expired", () => {
    expect(portalInviteState({ accepted_at: null, revoked_at: past, expires_at: past }, now)).toBe("revoked");
  });
});

describe("endOfOsloDay", () => {
  it("is midnight Oslo time after the day, in summer (UTC+2) and winter (UTC+1)", () => {
    expect(endOfOsloDay("2027-06-14").toISOString()).toBe("2027-06-14T22:00:00.000Z");
    expect(endOfOsloDay("2027-01-14").toISOString()).toBe("2027-01-14T23:00:00.000Z");
  });

  it("handles the days the clocks change", () => {
    expect(endOfOsloDay("2027-03-28").toISOString()).toBe("2027-03-28T22:00:00.000Z");
    expect(endOfOsloDay("2027-10-31").toISOString()).toBe("2027-10-31T23:00:00.000Z");
  });
});

describe("portalInviteExpiry", () => {
  it("lasts until the wedding day is over", () => {
    expect(portalInviteExpiry({ eventDate: "2027-06-14" }, now)).toBe("2027-06-14T22:00:00.000Z");
  });

  it("uses the last day of a multi-day booking", () => {
    expect(portalInviteExpiry({ eventDate: "2027-06-14", eventEndDate: "2027-06-16" }, now)).toBe(
      "2027-06-16T22:00:00.000Z",
    );
  });

  it("gives at least 14 days when the event is near or past", () => {
    expect(portalInviteExpiry({ eventDate: "2026-11-15" }, now)).toBe("2026-11-26T10:00:00.000Z");
    expect(portalInviteExpiry({ eventDate: "2026-01-01" }, now)).toBe("2026-11-26T10:00:00.000Z");
  });

  it("is 14 days without an event date", () => {
    expect(portalInviteExpiry({ eventDate: null }, now)).toBe("2026-11-26T10:00:00.000Z");
    expect(portalInviteExpiry(null, now)).toBe("2026-11-26T10:00:00.000Z");
  });
});

describe("shouldAutoInvite", () => {
  it("needs the portal on AND auto-invite on", () => {
    expect(shouldAutoInvite({ portal_enabled: true, portal_auto_invite: true })).toBe(true);
    expect(shouldAutoInvite({ portal_enabled: false, portal_auto_invite: true })).toBe(false);
    expect(shouldAutoInvite({ portal_enabled: true, portal_auto_invite: false })).toBe(false);
  });
});

describe("portalInviteStatesByBooking", () => {
  const row = (over: Partial<Parameters<typeof portalInviteStatesByBooking>[0][number]>) => ({
    booking_id: "b1",
    accepted_at: null,
    revoked_at: null,
    expires_at: future,
    created_at: "2026-11-05T00:00:00Z",
    ...over,
  });

  it("uses the newest invitation per booking", () => {
    const map = portalInviteStatesByBooking(
      [row({ expires_at: past, created_at: "2026-10-01T00:00:00Z" }), row({ created_at: "2026-11-10T00:00:00Z" })],
      now,
    );
    expect(map.get("b1")).toBe("pending");
  });

  it("ignores revoked invitations and leaves bookings without one out", () => {
    const map = portalInviteStatesByBooking([row({ revoked_at: past }), row({ booking_id: "b2", accepted_at: past })], now);
    expect(map.has("b1")).toBe(false);
    expect(map.get("b2")).toBe("accepted");
  });
});
