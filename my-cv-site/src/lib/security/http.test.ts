import { describe, it, expect, vi } from "vitest";
import { publicErrorResponse, readJsonObject, rejectAutomatedSubmission } from "./http";

describe("publicErrorResponse", () => {
  it.each([
    ["invalidRequest", 400, "Invalid request"],
    ["forbidden", 403, "Forbidden"],
    ["notFound", 404, "Not found"],
    ["unavailable", 500, "Service unavailable"],
  ] as const)("answers %s with its fixed status and text", async (kind, status, error) => {
    const response = publicErrorResponse(kind);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
  });

  it("adds a known reason the form can act on", async () => {
    expect(await publicErrorResponse("invalidRequest", "notBookable").json()).toEqual({
      error: "Invalid request",
      reason: "notBookable",
    });
  });
});

describe("readJsonObject", () => {
  const request = (body: string) => new Request("http://localhost/api", { method: "POST", body });

  it("reads an object", async () => {
    expect(await readJsonObject(request('{"name":"Jane"}'))).toEqual({ name: "Jane" });
  });

  it.each(["{broken", "", "null", "[]", '"text"', "5"])("refuses %j", async (body) => {
    expect(await readJsonObject(request(body))).toBeNull();
  });
});

describe("rejectAutomatedSubmission", () => {
  it("lets a human submission through", () => {
    expect(rejectAutomatedSubmission("booking", { formStartedAt: 0 }, 10_000)).toBeNull();
  });

  it("answers 422 and logs the route and signal without the submitted data", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const response = rejectAutomatedSubmission(
      "contact",
      { company_website: "bot", email: "jane@example.com" },
      10_000
    );
    expect(response?.status).toBe(422);
    expect(await response?.json()).toEqual({ reason: "looksAutomated" });
    expect(warn).toHaveBeenCalledWith("Automated submission rejected: route=contact signal=honeypot");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("jane@example.com");
    warn.mockRestore();
  });

  it("names the timing signal for a submit under two seconds", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(rejectAutomatedSubmission("booking", { formStartedAt: 9_000 }, 10_000)?.status).toBe(422);
    expect(warn).toHaveBeenCalledWith("Automated submission rejected: route=booking signal=tooFast");
    warn.mockRestore();
  });
});
