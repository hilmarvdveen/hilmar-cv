import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { __resetRateLimitStore } from "@/lib/security/rate-limit";

const sendMail = vi.fn();
const createCalendarEvent = vi.fn();
const getGraphCredentials = vi.fn();
const fetchDayEvents = vi.fn();
const slotRefusal = vi.fn();
vi.mock("@/lib/graph", () => ({
  getGraphCredentials: () => getGraphCredentials(),
  getAccessToken: vi.fn(async () => "token"),
  getGraphClient: vi.fn(() => ({})),
  sendMail: (...args: unknown[]) => sendMail(...args),
  createCalendarEvent: (...args: unknown[]) => createCalendarEvent(...args),
  fetchDayEvents: (...args: unknown[]) => fetchDayEvents(...args),
  slotRefusal: (...args: unknown[]) => slotRefusal(...args),
  bookingTimezoneDateKey: () => "2026-10-09",
  BOOKING_TIMEZONE: "Europe/Amsterdam",
}));

import { POST } from "./route";

const CREDS = {
  clientId: "id",
  clientSecret: "secret",
  tenantId: "tenant",
  smtpUser: "hilmar@hilmarvanderveen.com",
};

function future(daysAhead = 5) {
  return new Date(Date.now() + daysAhead * 86400000).toISOString();
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("https://www.hilmarvanderveen.com/api/booking", {
    method: "POST",
    headers: {
      origin: "https://www.hilmarvanderveen.com",
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  __resetRateLimitStore();
  sendMail.mockReset().mockResolvedValue(undefined);
  createCalendarEvent.mockReset().mockResolvedValue({ joinUrl: undefined });
  getGraphCredentials.mockReset().mockReturnValue(CREDS);
  fetchDayEvents.mockReset().mockResolvedValue([]);
  slotRefusal.mockReset().mockReturnValue(null);
});

const valid = () => ({
  name: "Jane",
  email: "jane@example.com",
  date: future(),
  company: "Acme",
  topic: "Legacy checkout",
  locale: "en",
  formStartedAt: Date.now() - 10000,
});

describe("POST /api/booking", () => {
  it("rejects cross-origin with 403", async () => {
    const response = await POST(post(valid(), { origin: "https://evil.example.com" }));
    expect(response.status).toBe(403);
  });

  it("returns 400 when the date is missing", async () => {
    const response = await POST(post({ ...valid(), date: undefined }));
    expect(response.status).toBe(400);
  });

  it("returns 400 for a past booking date", async () => {
    const response = await POST(post({ ...valid(), date: new Date(Date.now() - 86400000).toISOString() }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid request", reason: "notBookable" });
  });

  it("rejects the honeypot with 422 and creates no event", async () => {
    const response = await POST(post({ ...valid(), company_website: "bot" }));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ reason: "looksAutomated" });
    expect(createCalendarEvent).not.toHaveBeenCalled();
  });

  it("answers 409 when the slot was taken in the meantime and creates no event", async () => {
    slotRefusal.mockReturnValue("taken");
    const response = await POST(post(valid()));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ reason: "slotTaken" });
    expect(createCalendarEvent).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("answers 400 for a time that is not a bookable slot and creates no event", async () => {
    for (const refusal of ["notASlot", "tooSoon"]) {
      slotRefusal.mockReturnValue(refusal);
      const response = await POST(post(valid()));
      expect(response.status).toBe(400);
      expect((await response.json()).reason).toBe("notBookable");
    }
    expect(createCalendarEvent).not.toHaveBeenCalled();
  });

  it("checks the requested time against that day in the owner calendar", async () => {
    const body = valid();
    await POST(post(body));
    expect(fetchDayEvents).toHaveBeenCalledWith(expect.anything(), CREDS.smtpUser, "2026-10-09");
    expect(slotRefusal.mock.calls[0][0]).toEqual(new Date(body.date));
  });

  it("logs the outcome without the visitor's name or email", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await POST(post(valid()));
    const logged = JSON.stringify(log.mock.calls);
    expect(log).toHaveBeenCalled();
    expect(logged).not.toContain("jane@example.com");
    expect(logged).not.toContain("Jane");
    log.mockRestore();
  });

  it("creates an event, notifies the owner and confirms to the visitor", async () => {
    const response = await POST(post(valid()));
    expect(response.status).toBe(200);
    expect(createCalendarEvent).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledTimes(2);
    const mails = sendMail.mock.calls.map((call) => call[2] as Record<string, string>);
    const notification = mails.find((mail) => mail.to === CREDS.smtpUser);
    const confirmation = mails.find((mail) => mail.to === "jane@example.com");
    expect(notification?.subject).toContain("Nieuwe boeking: Jane");
    expect(notification?.replyTo).toBe("jane@example.com");
    expect(notification?.body).toContain("Acme");
    expect(confirmation?.subject).toContain("Confirmed: our call on");
    expect(createCalendarEvent.mock.calls[0][2].subject).toContain("Intro call:");
  });

  it("reports a booking as made when the appointment exists and the mails fail", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendMail.mockRejectedValue(new Error("mailbox jane@example.com is down"));
    const response = await POST(post(valid()));
    expect(response.status).toBe(200);
    expect(createCalendarEvent).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledTimes(2);
    const lines = JSON.stringify(logged.mock.calls);
    expect(lines).toContain("notification, confirmation");
    expect(lines).not.toContain("jane@example.com");
    logged.mockRestore();
  });

  it("still confirms to the visitor when the mail to the owner fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendMail.mockRejectedValueOnce(new Error("down"));
    const response = await POST(post(valid()));
    expect(response.status).toBe(200);
    expect(sendMail.mock.calls[1][2].to).toBe("jane@example.com");
    expect(JSON.stringify(logged.mock.calls)).not.toContain("confirmation");
    logged.mockRestore();
  });

  it("writes Dutch emails when the visitor booked in Dutch", async () => {
    await POST(post({ ...valid(), locale: "nl" }));
    const mails = sendMail.mock.calls.map((call) => call[2] as Record<string, string>);
    const confirmation = mails.find((mail) => mail.to === "jane@example.com");
    expect(confirmation?.subject).toContain("Bevestigd: ons gesprek op");
    expect(createCalendarEvent.mock.calls[0][2].subject).toContain("Kennismaking:");
  });

  it("escapes the visitor's topic in the calendar event body", async () => {
    await POST(post({ ...valid(), topic: "<b>x</b>" }));
    const arg = createCalendarEvent.mock.calls[0][2];
    expect(arg.htmlBody).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(arg.htmlBody).not.toContain("<b>x</b>");
  });

  it("includes the Teams join link from createCalendarEvent in both email bodies", async () => {
    createCalendarEvent.mockResolvedValue({
      joinUrl: "https://teams.microsoft.com/l/meetup-join/abc",
    });
    await POST(post(valid()));
    const mails = sendMail.mock.calls.map((call) => call[2] as Record<string, string>);
    expect(
      mails.every((mail) =>
        mail.body.includes("https://teams.microsoft.com/l/meetup-join/abc")
      )
    ).toBe(true);
  });

  it("omits any Teams mention from both email bodies when no join link comes back", async () => {
    await POST(post(valid()));
    const mails = sendMail.mock.calls.map((call) => call[2] as Record<string, string>);
    expect(mails.every((mail) => !mail.body.includes("Teams"))).toBe(true);
  });
});
