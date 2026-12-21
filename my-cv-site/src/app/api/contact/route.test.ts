import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { __resetRateLimitStore } from "@/lib/security/rate-limit";
import { renderContactConfirmationEmail } from "@/lib/email";

const sendMail = vi.fn();
const getGraphCredentials = vi.fn();
vi.mock("@/lib/graph", () => ({
  getGraphCredentials: () => getGraphCredentials(),
  getAccessToken: vi.fn(async () => "token"),
  getGraphClient: vi.fn(() => ({})),
  sendMail: (...args: unknown[]) => sendMail(...args),
}));

import { POST } from "./route";

const CREDS = {
  clientId: "id",
  clientSecret: "secret",
  tenantId: "tenant",
  smtpUser: "hilmar@hilmarvanderveen.com",
};

function post(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("https://www.hilmarvanderveen.com/api/contact", {
    method: "POST",
    headers: {
      origin: "https://www.hilmarvanderveen.com",
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const valid = {
  name: "Jane Doe",
  email: "jane@example.com",
  message: "Hello there",
  formStartedAt: Date.now() - 10000,
};

beforeEach(() => {
  __resetRateLimitStore();
  sendMail.mockReset();
  sendMail.mockResolvedValue(undefined);
  getGraphCredentials.mockReset();
  getGraphCredentials.mockReturnValue(CREDS);
});

describe("POST /api/contact", () => {
  it("rejects cross-origin requests with 403", async () => {
    const response = await POST(post(valid, { origin: "https://evil.example.com" }));
    expect(response.status).toBe(403);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("returns 400 when required fields are missing", async () => {
    const response = await POST(post({ ...valid, email: "" }));
    expect(response.status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("returns 400 on invalid email", async () => {
    const response = await POST(post({ ...valid, email: "not-an-email" }));
    expect(response.status).toBe(400);
  });

  it("returns 400 when the company field exceeds the maximum length", async () => {
    const response = await POST(post({ ...valid, company: "x".repeat(101) }));
    expect(response.status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("returns 400 when the intended start field exceeds the maximum length", async () => {
    const response = await POST(post({ ...valid, start: "x".repeat(81) }));
    expect(response.status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("rejects the honeypot with 422 and sends nothing", async () => {
    const response = await POST(post({ ...valid, company_website: "bot" }));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ reason: "looksAutomated" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("returns 500 (config error) when Graph credentials are missing", async () => {
    getGraphCredentials.mockReturnValue(null);
    const response = await POST(post(valid));
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: "Service unavailable" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("logs the outcome without the visitor's name or email", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await POST(post(valid));
    const logged = JSON.stringify(log.mock.calls);
    expect(log).toHaveBeenCalled();
    expect(logged).not.toContain("jane@example.com");
    expect(logged).not.toContain("Jane");
    log.mockRestore();
  });

  it("sends both emails on the happy path", async () => {
    const response = await POST(post(valid));
    expect(response.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it("escapes user input in the HTML confirmation email", async () => {
    await POST(post({ ...valid, name: '<img src=x onerror=alert(1)>' }));
    const htmlCall = sendMail.mock.calls.find((call) => call[2]?.isHtml === true);
    expect(htmlCall).toBeTruthy();
    const body: string = htmlCall![2].body;
    expect(body).not.toContain("<img src=x");
    expect(body).toContain("&lt;img src=x");
  });

  it("adds escaped company and start rows to the owner notification when provided", async () => {
    await POST(
      post({
        ...valid,
        company: "<script>evil()</script>",
        start: "1 oktober 2026",
      })
    );
    const ownerCall = sendMail.mock.calls.find((call) => call[2]?.to === CREDS.smtpUser);
    expect(ownerCall).toBeTruthy();
    const body: string = ownerCall![2].body;
    expect(body).not.toContain("<script>evil()</script>");
    expect(body).toContain("&lt;script&gt;evil()&lt;/script&gt;");
    expect(body).toContain("Startdatum: 1 oktober 2026");
  });

  it("marks company and start as not provided in the owner notification when omitted", async () => {
    await POST(post(valid));
    const ownerCall = sendMail.mock.calls.find((call) => call[2]?.to === CREDS.smtpUser);
    expect(ownerCall).toBeTruthy();
    const body: string = ownerCall![2].body;
    expect(body).toContain("Bedrijf: Niet opgegeven");
    expect(body).toContain("Startdatum: Niet opgegeven");
  });

  it("sends the visitor confirmation rendered by the shared template for the default locale", async () => {
    await POST(post(valid));
    const expected = renderContactConfirmationEmail({ locale: "en", name: valid.name });
    const visitorCall = sendMail.mock.calls.find((call) => call[2]?.to === valid.email);
    expect(visitorCall?.[2]).toMatchObject({
      subject: expected.subject,
      body: expected.html,
      isHtml: true,
    });
  });

  it("sends the Dutch confirmation rendered by the shared template when the visitor posts locale nl", async () => {
    await POST(post({ ...valid, locale: "nl" }));
    const expected = renderContactConfirmationEmail({ locale: "nl", name: valid.name });
    const visitorCall = sendMail.mock.calls.find((call) => call[2]?.to === valid.email);
    expect(visitorCall?.[2]).toMatchObject({
      subject: expected.subject,
      body: expected.html,
      isHtml: true,
    });
  });

  it("confirms a received message when only the copy to the visitor fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendMail.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("mailbox full"));
    const response = await POST(post(valid));
    expect(response.status).toBe(200);
    expect(JSON.stringify(log.mock.calls)).not.toContain(valid.email);
    log.mockRestore();
  });

  it("returns a generic 500 without leaking details on Graph failure", async () => {
    sendMail.mockRejectedValueOnce(new Error("super secret graph internals"));
    const response = await POST(post(valid));
    expect(response.status).toBe(500);
    const json = await response.json();
    expect(json.error).toBe("Service unavailable");
    expect(JSON.stringify(json)).not.toContain("super secret graph internals");
  });
});
