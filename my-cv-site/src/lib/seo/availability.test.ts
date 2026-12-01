import { describe, expect, it } from "vitest";
import englishMessages from "@/i18n/messages/en.json";
import dutchMessages from "@/i18n/messages/nl.json";
import * as metaConstants from "./constants/meta-constants";
import * as pageContent from "./constants/page-content";
import { pastAvailabilityDates } from "./availability";
import { SEOFactory } from "./factory";

const REVIEW_DAY = new Date("2026-10-05T12:00:00Z");

const messagesByLocale = { en: englishMessages, nl: dutchMessages } as const;

const IMMEDIATE_AVAILABILITY =
  /\bavailable (?:immediately|now)\b|\bimmediate(?:ly)? availab|\bdirecte? (?:beschikbaar|inzetbaar)|\b(?:meteen|nu) beschikbaar|\bper direct\b|^(?:immediately|direct)(?:\.|$)/i;

function collectStrings(node: unknown, path: string, found: [string, string][]): [string, string][] {
  if (typeof node === "string") {
    found.push([path, node]);
  } else if (node && typeof node === "object") {
    for (const [key, child] of Object.entries(node)) {
      collectStrings(child, path ? `${path}.${key}` : key, found);
    }
  }
  return found;
}

describe("pastAvailabilityDates", () => {
  it("flags an availability date that has passed", () => {
    expect(pastAvailabilityDates("Available from 1 October 2026, earlier by arrangement", REVIEW_DAY)).toEqual([
      "Available from 1 October 2026",
    ]);
    expect(pastAvailabilityDates("Beschikbaar vanaf 1 oktober 2026", REVIEW_DAY)).toEqual([
      "Beschikbaar vanaf 1 oktober 2026",
    ]);
  });

  it("flags a bare from date and a date without a year", () => {
    expect(pastAvailabilityDates("From 1 October 2026", REVIEW_DAY)).toEqual(["From 1 October 2026"]);
    expect(pastAvailabilityDates("Can you start before 1 October?", REVIEW_DAY)).toEqual([
      "start before 1 October",
    ]);
  });

  it("accepts a date that is still ahead", () => {
    expect(pastAvailabilityDates("Beschikbaar vanaf 1 december 2026", REVIEW_DAY)).toEqual([]);
    expect(pastAvailabilityDates("Available from 5 October 2026", REVIEW_DAY)).toEqual([]);
  });

  it("ignores a past date outside an availability phrase", () => {
    expect(
      pastAvailabilityDates("On 1 October 2026 bol.com ended the engagement of all external staff.", REVIEW_DAY),
    ).toEqual([]);
  });
});

describe("availability stays current", () => {
  const today = new Date();

  it.each(Object.entries(messagesByLocale))("%s messages name no availability date that has passed", (_, messages) => {
    const stale = collectStrings(messages, "", [])
      .map(([path, text]) => [path, pastAvailabilityDates(text, today)] as const)
      .filter(([, phrases]) => phrases.length > 0);
    expect(stale).toEqual([]);
  });

  it("the SEO constants name no availability date that has passed", () => {
    const stale = collectStrings({ ...metaConstants, ...pageContent }, "", [])
      .map(([path, text]) => [path, pastAvailabilityDates(text, today)] as const)
      .filter(([, phrases]) => phrases.length > 0);
    expect(stale).toEqual([]);
  });
});

describe("the site makes no immediate availability claim", () => {
  const claimsIn = (source: unknown) =>
    collectStrings(source, "", []).filter(([, text]) => IMMEDIATE_AVAILABILITY.test(text));

  it.each([
    "Available immediately",
    "Immediately",
    "Immediately. 32 to 40 hours a week.",
    "the rate, immediate availability, hybrid work",
    "Direct beschikbaar",
    "Direct",
    "Direct. 32 tot 40 uur per week.",
    "directe beschikbaarheid",
    "Per direct beschikbaar",
  ])("recognises the claim in %s", (text) => {
    expect(claimsIn([text])).toHaveLength(1);
  });

  it.each(["Direct in je agenda", "Direct contact", "Straight into your calendar", "4 times available"])(
    "accepts %s",
    (text) => {
      expect(claimsIn([text])).toEqual([]);
    },
  );

  it.each(Object.entries(messagesByLocale))("%s messages", (_, messages) => {
    expect(claimsIn(messages)).toEqual([]);
  });

  it("the SEO constants, apart from the short value the seed needs", () => {
    const claims = claimsIn({ ...metaConstants, ...pageContent }).map(([path]) => path);
    expect(claims).toEqual(["AVAILABILITY.SHORT.en", "AVAILABILITY.SHORT.nl"]);
  });

  it.each(["en", "nl"] as const)("the %s home, FAQ and about metadata and structured data", (locale) => {
    for (const page of [SEOFactory.homepage(locale), SEOFactory.faq(locale, []), SEOFactory.about(locale)]) {
      expect(claimsIn([page.metadata, JSON.parse(page.structuredData)])).toEqual([]);
    }
  });
});
