import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/PageHero";
import { Breadcrumb } from "@/components/Breadcrumb";
import { Button } from "@/components/Button";
import { RegionHub } from "@/features/regions";
import { engagementsInProvince, homeProvince } from "@/features/about";
import { workHistory } from "@/data/workHistory";
import { REGIONS, REGION_PATH, engagementsOutsideRegions, regionEngagements, regionPath } from "@/data/regions";
import { localizedAlternates, localizedOpenGraph } from "@/lib/seo";
import { regionHubSchema } from "@/lib/seo/regionSchema";

type Props = {
  params: Promise<{ locale: string }>;
};

const formatCityList = (locale: string, names: string[]): string =>
  new Intl.ListFormat(locale, { type: "conjunction" }).format(names);

const provinceEngagements = engagementsInProvince(homeProvince);
const provinceFacts = { province: homeProvince, provinceCount: provinceEngagements.length };
const withoutCityPage = engagementsOutsideRegions();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "regions" });
  const title = t("hub.title");
  const cities = formatCityList(locale, REGIONS.map((region) => t(`${region.id}.name`)));
  const description = t("hub.description", { cities, ...provinceFacts });
  return {
    title,
    description,
    alternates: localizedAlternates(REGION_PATH, locale),
    ...localizedOpenGraph(REGION_PATH, locale, title, description),
  };
}

export default async function RegionHubPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "regions" });
  const home = await getTranslations({ locale, namespace: "home" });
  const breadcrumb = await getTranslations({ locale, namespace: "breadcrumb" });
  const cities = formatCityList(locale, REGIONS.map((region) => t(`${region.id}.name`)));
  const engagementCounts = Object.fromEntries(REGIONS.map((region) => [region.id, regionEngagements(region).length]));
  const structuredData = regionHubSchema({
    locale: locale === "en" ? "en" : "nl",
    title: t("hub.title"),
    description: t("hub.description", { cities, ...provinceFacts }),
    homeLabel: breadcrumb("home"),
    hubLabel: breadcrumb("regions"),
    hubPath: regionPath(),
    province: homeProvince,
    cities: REGIONS.map((region) => ({ id: region.id, name: t(`${region.id}.name`) })),
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <PageHero
        title={t("hub.heroTitle")}
        description={t("hub.heroDescription", { cities })}
        badge={t("shared.eyebrow")}
        breadcrumb={<Breadcrumb />}
        actions={
          <Button href="/book" variant="primary" size="lg" data-placement="region-hub-hero">
            {home("hero.bookCall")}
          </Button>
        }
      />
      <RegionHub
        regions={REGIONS}
        engagementCounts={engagementCounts}
        province={homeProvince}
        provinceEngagements={provinceEngagements.filter((entry) => withoutCityPage.includes(entry))}
        provinceEngagementsWithCityPage={provinceEngagements.filter((entry) => !withoutCityPage.includes(entry))}
        outside={withoutCityPage.filter((entry) => !provinceEngagements.includes(entry))}
        totalEngagements={workHistory.length}
      />
    </>
  );
}
