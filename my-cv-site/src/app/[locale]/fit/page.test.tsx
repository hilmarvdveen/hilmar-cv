import { afterEach, describe, expect, it, vi } from "vitest";

const getTranslations = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("next-intl/server", () => ({
  getTranslations: (...parameters: unknown[]) => getTranslations(...parameters),
}));

import FitPage, { generateMetadata } from "./page";

const props = (locale: string, searchParams: { result?: string; key?: string } = {}) => ({
  params: Promise.resolve({ locale }),
  searchParams: Promise.resolve(searchParams),
});

afterEach(() => {
  vi.unstubAllEnvs();
  getTranslations.mockReset();
});

describe("the fit page while the fit check is paused", () => {
  it.each(["nl", "en"])("answers not found in %s before reading anything", async (locale) => {
    vi.stubEnv("FIT_CHECK_ENABLED", undefined);
    await expect(generateMetadata(props(locale))).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(FitPage(props(locale))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getTranslations).not.toHaveBeenCalled();
  });

  it("answers not found with a result link and key as well", async () => {
    vi.stubEnv("FIT_CHECK_ENABLED", "false");
    await expect(FitPage(props("en", { result: "a".repeat(32), key: "b" }))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(getTranslations).not.toHaveBeenCalled();
  });
});
