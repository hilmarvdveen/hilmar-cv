import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { RegionHub } from "./RegionHub";
import { REGIONS } from "@/data/regions";
import { workHistory } from "@/data/workHistory";

vi.mock("next-intl", () => {
  const t = ((key: string, values?: Record<string, string | number>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key) as ((key: string) => string) & {
    raw: (key: string) => unknown;
    rich: (key: string, values: Record<string, unknown>) => React.ReactNode;
  };
  t.raw = () => [];
  t.rich = (key, values) => (
    <>
      {key}:{String(values.count)},{String(values.total)} {(values.clients as () => React.ReactNode)()}
    </>
  );
  return { useTranslations: () => t, useLocale: () => "nl" };
});

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, className, ...rest }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className} {...rest}>
      {children}
    </a>
  ),
}));

describe("RegionHub", () => {
  it("renders the home base, one card per city, the rest of the map and the close", () => {
    const entries = (...ids: string[]) => workHistory.filter((entry) => ids.includes(entry.id));
    const outside = entries("belastingdienst", "athlon", "ortec");
    const inProvince = entries("niped", "transdev");
    render(
      <RegionHub
        regions={REGIONS}
        engagementCounts={{ amsterdam: 4, utrecht: 2, rotterdam: 1, "den-haag": 0 }}
        outside={outside}
        province="Noord-Holland"
        provinceEngagements={inProvince}
        provinceEngagementsWithCityPage={entries("conclusion", "randstad")}
        totalEngagements={12}
      />
    );
    expect(screen.getByRole("heading", { level: 2, name: "hub.baseTitle" })).toBeInTheDocument();
    expect(screen.getByText("hub.baseBody:Noord-Holland")).toBeInTheDocument();
    expect(screen.getByText("hub.baseRhythm")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: `hub.citiesTitle:${REGIONS.length}` })
    ).toBeInTheDocument();
    const cityLinks = screen.getAllByRole("link", { name: /^hub\.cityLink:/ });
    expect(cityLinks.map((link) => link.getAttribute("href"))).toEqual(REGIONS.map((region) => `/freelance-frontend-developer/${region.id}`));
    expect(screen.getByText("amsterdam.hubLine:4")).toBeInTheDocument();
    expect(screen.getByText(`hub.restBody:${REGIONS.length},Noord-Holland`)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "hub.provinceTitle:Noord-Holland" })).toHaveAttribute("id", "region-province");
    const province = within(screen.getByRole("region", { name: "hub.provinceTitle:Noord-Holland" }));
    expect(province.getByText(/hub\.provinceBody:4,12/)).toBeInTheDocument();
    expect(province.getByRole("link", { name: "randstad.company" })).toHaveAttribute("href", "/experience/randstad");
    expect(province.getByRole("link", { name: "conclusion.company" })).toHaveAttribute("href", "/experience/conclusion");
    expect(province.getAllByRole("article")).toHaveLength(inProvince.length);
    const rest = within(screen.getByRole("region", { name: "hub.restTitle" }));
    const outsideLinks = rest.getAllByRole("link", { name: /^readMore:/ });
    expect(outsideLinks).toHaveLength(outside.length);
    expect(outsideLinks[0]).toHaveAttribute("href", `/experience/${outside[0].id}`);
    expect(outsideLinks[0]).toHaveAccessibleName(`readMore:${outside[0].id}.company`);
    expect(screen.getByText(`${outside[0].id}.summary`)).toBeInTheDocument();
    const outsideCards = rest.getAllByRole("article");
    expect(outsideCards).toHaveLength(outside.length);
    expect(rest.getAllByRole("img")[0]).toHaveAccessibleName(`images.companyLogoAlt:${outside[0].company}`);
    expect(screen.getByText("hub.remoteBody")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "close.button" })).toHaveAttribute("data-placement", "region-hub-close");
  });
});
