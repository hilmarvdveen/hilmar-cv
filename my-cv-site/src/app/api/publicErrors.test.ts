import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { __resetRateLimitStore } from "@/lib/security/rate-limit";
import { POST as postBooking } from "./booking/route";
import { GET as getSlots } from "./booking/slots/route";
import { POST as postContact } from "./contact/route";
import { POST as postCvDownload } from "./cv-download/route";

const apiFolder = join(process.cwd(), "src/app/api");
const routeFiles = readdirSync(apiFolder, { recursive: true })
  .map(String)
  .filter((name) => name.endsWith("route.ts"));

describe("what an API route may tell a visitor", () => {
  it.each(routeFiles)("%s takes every error text from the fixed list", (name) => {
    const source = readFileSync(join(apiFolder, name), "utf8");
    expect(source).not.toMatch(/[{,]\s*error:/);
    expect(source).not.toMatch(/\b(error|cause|exception)\.(message|stack)\b/);
    expect(source).not.toMatch(/validation\.error|Check\.error/);
    expect(source).not.toMatch(/request\.json\(/);
  });
});

describe("broken input", () => {
  const post = (body: string) =>
    new NextRequest("http://localhost:3000/api/any", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body,
    });

  it.each([
    ["booking", postBooking],
    ["contact", postContact],
    ["cv-download", postCvDownload],
  ])("%s refuses it without an explanation", async (_, handler) => {
    for (const body of ["{broken", "null", "[]", "{}"]) {
      __resetRateLimitStore();
      const response = await handler(post(body));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Invalid request" });
    }
  });

  it("refuses a date that does not exist before calling the calendar", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await getSlots(
      new NextRequest("http://localhost:3000/api/booking/slots?date=2099-13-45")
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid request" });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
