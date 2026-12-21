import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { __resetRateLimitStore } from "@/lib/security/rate-limit";

const agentCalls = vi.hoisted(() => ({
  getFitAgentConfiguration: vi.fn(),
  getFitLeadsToken: vi.fn(),
  requestFitAnswer: vi.fn(),
  requestFitJobStatus: vi.fn(),
  requestLead: vi.fn(),
  requestRecentLeads: vi.fn(),
  requestStoredFitResult: vi.fn(),
  requestTailoredCv: vi.fn(),
  requestTailoredCvStatus: vi.fn(),
  startFitJob: vi.fn(),
  fetchTailoredCvDocument: vi.fn(),
}));

const graphCalls = vi.hoisted(() => ({
  getGraphCredentials: vi.fn(),
  getAccessToken: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("@/lib/fit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/fit")>("@/lib/fit");
  return { ...actual, ...agentCalls };
});

vi.mock("@/lib/graph", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, ...graphCalls };
});

import { POST as submitPost } from "./route";
import { GET as statusGet } from "./status/route";
import { GET as resultGet } from "./result/route";
import { POST as questionPost } from "./question/route";
import { GET as cvGet, POST as cvPost } from "./cv/route";
import { GET as cvStatusGet } from "./cv/status/route";
import { POST as cvRequestPost } from "./cv-request/route";
import { GET as digestGet } from "./leads-digest/route";

const ORIGIN = "https://www.hilmarvanderveen.com";

const request = (path: string, method: "GET" | "POST", headers: Record<string, string> = {}) =>
  new NextRequest(`${ORIGIN}/api/fit${path}`, {
    method,
    headers: { origin: ORIGIN, "x-forwarded-for": "203.0.113.7", ...headers },
    ...(method === "POST" ? { body: "{}" } : {}),
  });

const pausedRoutes: Array<[string, (incoming: NextRequest) => Promise<Response>, string, "GET" | "POST"]> = [
  ["POST /api/fit", submitPost, "", "POST"],
  ["GET /api/fit/status", statusGet, "/status", "GET"],
  ["GET /api/fit/result", resultGet, "/result", "GET"],
  ["POST /api/fit/question", questionPost, "/question", "POST"],
  ["POST /api/fit/cv", cvPost, "/cv", "POST"],
  ["GET /api/fit/cv", cvGet, "/cv", "GET"],
  ["GET /api/fit/cv/status", cvStatusGet, "/cv/status", "GET"],
  ["POST /api/fit/cv-request", cvRequestPost, "/cv-request", "POST"],
];

const expectNoOutsideCalls = () => {
  for (const call of [...Object.values(agentCalls), ...Object.values(graphCalls)]) {
    expect(call).not.toHaveBeenCalled();
  }
};

beforeEach(() => {
  __resetRateLimitStore();
  vi.stubEnv("FIT_CHECK_ENABLED", undefined);
  vi.stubEnv("CRON_SECRET", "cron-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("the paused fit check", () => {
  it.each(pausedRoutes)("%s answers 404 and never calls the agent", async (_name, handler, path, method) => {
    const response = await handler(request(path, method));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
    expectNoOutsideCalls();
  });

  it.each(pausedRoutes)("%s answers 404 even for a cross-site origin", async (_name, handler, path, method) => {
    const response = await handler(request(path, method, { origin: "https://evil.example.com" }));
    expect(response.status).toBe(404);
    expectNoOutsideCalls();
  });

  it("the weekly digest answers 404 to an unauthorised caller before anything else", async () => {
    const response = await digestGet(request("/leads-digest", "GET"));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
    expectNoOutsideCalls();
  });

  it("the weekly digest returns early for the cron while paused", async () => {
    const response = await digestGet(
      request("/leads-digest", "GET", { authorization: "Bearer cron-secret" }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sent: false, paused: true });
    expectNoOutsideCalls();
  });
});
