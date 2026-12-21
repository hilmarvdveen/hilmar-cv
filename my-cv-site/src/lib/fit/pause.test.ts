import { afterEach, describe, expect, it, vi } from "vitest";
import { fitCheckPausedResponse, isFitCheckEnabled } from "./pause";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isFitCheckEnabled", () => {
  it("is enabled only for the exact value true", () => {
    vi.stubEnv("FIT_CHECK_ENABLED", "true");
    expect(isFitCheckEnabled()).toBe(true);
  });

  it.each(["false", "TRUE", "True", "1", "yes", ""])("is paused for %j", (value) => {
    vi.stubEnv("FIT_CHECK_ENABLED", value);
    expect(isFitCheckEnabled()).toBe(false);
  });

  it("is paused when the variable is unset", () => {
    vi.stubEnv("FIT_CHECK_ENABLED", undefined);
    expect(isFitCheckEnabled()).toBe(false);
  });
});

describe("fitCheckPausedResponse", () => {
  it("returns null when enabled", () => {
    vi.stubEnv("FIT_CHECK_ENABLED", "true");
    expect(fitCheckPausedResponse()).toBeNull();
  });

  it("returns a 404 with the not found body when paused", async () => {
    vi.stubEnv("FIT_CHECK_ENABLED", undefined);
    const response = fitCheckPausedResponse();
    expect(response?.status).toBe(404);
    expect(await response?.json()).toEqual({ error: "Not found" });
  });
});
