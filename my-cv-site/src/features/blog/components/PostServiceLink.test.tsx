import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import english from "@/i18n/messages/en.json";
import dutch from "@/i18n/messages/nl.json";
import { PostServiceLink } from "./PostServiceLink";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, locale: _locale, ...rest }: { children: React.ReactNode; href: string; locale?: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe("PostServiceLink", () => {
  it.each([
    ["frontend", "See the Frontend Development service", "/services/frontend"],
    ["fullstack", "See the Full-Stack Development service", "/services/fullstack"],
    ["designSystems", "See the Design Systems service", "/services/design-systems"],
    ["consulting", "See the Technical Consulting service", "/services/consulting"],
  ] as const)("names the %s service and links to its page", (service, name, path) => {
    render(
      <NextIntlClientProvider locale="en" messages={english}>
        <PostServiceLink locale="en" service={service} />
      </NextIntlClientProvider>
    );
    expect(screen.getByRole("link", { name })).toHaveAttribute("href", path);
  });

  it("names the service in Dutch", () => {
    render(
      <NextIntlClientProvider locale="nl" messages={dutch}>
        <PostServiceLink locale="nl" service="frontend" />
      </NextIntlClientProvider>
    );
    expect(screen.getByRole("link", { name: "Bekijk de dienst Frontend Development" })).toBeInTheDocument();
  });
});
