import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Section } from "@/components/Section";
import { Container } from "@/components/Container";
import { Card } from "@/components/Card";
import { SectionTitle } from "@/components/SectionTitle";
import { Button } from "@/components/Button";
import { Link } from "@/i18n/navigation";
import type { WorkEntry } from "@/data/workHistory";
import { PROVINCE_SECTION_ID, regionPath, type Region } from "@/data/regions";
import { CompactEngagementCard } from "@/features/experience/components/CompactEngagementCard";

type RegionHubProps = {
  regions: Region[];
  engagementCounts: Record<string, number>;
  province: string;
  provinceEngagements: WorkEntry[];
  provinceEngagementsWithCityPage: WorkEntry[];
  outside: WorkEntry[];
  totalEngagements: number;
};

const linkClass =
  "inline-flex min-h-6 items-center gap-1 rounded-md text-base font-semibold text-primary underline-offset-4 hover:underline focus-ring";

const inlineLinkClass =
  "rounded-md font-semibold text-primary underline underline-offset-4 focus-ring";

export const RegionHub = ({
  regions,
  engagementCounts,
  province,
  provinceEngagements,
  provinceEngagementsWithCityPage,
  outside,
  totalEngagements,
}: RegionHubProps) => {
  const locale = useLocale();
  const t = useTranslations("regions");
  const work = useTranslations("work");
  const home = useTranslations("home");
  const common = useTranslations("common");

  const renderCards = (entries: WorkEntry[]) => (
    <div className="grid grid-cols-1 gap-4">
      {entries.map((entry) => {
        const company = work(`${entry.id}.company`);
        return (
          <CompactEngagementCard
            key={entry.id}
            id={entry.id}
            logo={entry.logo}
            logoAlt={common("images.companyLogoAlt", { company: entry.company })}
            company={company}
            metaLine={work(`${entry.id}.location`)}
            summary={work(`${entry.id}.summary`)}
            readMoreLabel={work("readMore", { company })}
          />
        );
      })}
    </div>
  );

  const renderClientLinks = () =>
    new Intl.ListFormat(locale, { type: "conjunction" })
      .formatToParts(provinceEngagementsWithCityPage.map((entry) => entry.id))
      .map((part, index) => (
        <Fragment key={index}>
          {part.type === "element" ? (
            <Link href={`/experience/${part.value}`} className={inlineLinkClass}>
              {work(`${part.value}.company`)}
            </Link>
          ) : (
            part.value
          )}
        </Fragment>
      ));

  return (
    <>
      <Section background="white" aria-labelledby="region-base-heading">
        <Container width="narrow">
          <SectionTitle id="region-base-heading" title={t("hub.baseTitle")} />
          <Card variant="quiet">
            <p className="text-lg leading-relaxed text-textMain">
              {t("hub.baseBody", { province })}
            </p>
            <p className="mt-3 text-base leading-relaxed text-gray-600">{t("hub.baseRhythm")}</p>
          </Card>
        </Container>
      </Section>

      <Section background="light" aria-labelledby="region-cities-heading">
        <Container>
          <SectionTitle id="region-cities-heading" title={t("hub.citiesTitle", { count: regions.length })} />
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {regions.map((region) => (
              <Card key={region.id} className="flex h-full flex-col">
                <h3 className="text-lg font-bold text-textMain">{t(`${region.id}.name`)}</h3>
                <p className="mt-2 flex-1 text-base leading-relaxed text-gray-600">
                  {t(`${region.id}.hubLine`, { count: engagementCounts[region.id] ?? 0 })}
                </p>
                <Link href={regionPath(region)} className={`${linkClass} mt-4 self-start`} data-placement="region-hub-city">
                  {t("hub.cityLink", { city: t(`${region.id}.name`) })}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Card>
            ))}
          </div>
        </Container>
      </Section>

      <Section id={PROVINCE_SECTION_ID} background="white" aria-labelledby="region-province-heading">
        <Container width="narrow">
          <SectionTitle
            id="region-province-heading"
            title={t("hub.provinceTitle", { province })}
            subtitle={t.rich("hub.provinceBody", {
              province,
              count: provinceEngagements.length + provinceEngagementsWithCityPage.length,
              total: totalEngagements,
              clients: renderClientLinks,
            })}
          />
          {renderCards(provinceEngagements)}
        </Container>
      </Section>

      <Section background="light" aria-labelledby="region-rest-heading">
        <Container width="narrow">
          <SectionTitle
            id="region-rest-heading"
            title={t("hub.restTitle")}
            subtitle={t("hub.restBody", { count: regions.length, province })}
          />
          {renderCards(outside)}
        </Container>
      </Section>

      <Section background="white" aria-labelledby="region-remote-heading">
        <Container width="narrow">
          <SectionTitle id="region-remote-heading" title={t("hub.remoteTitle")} />
          <Card>
            <p className="text-base leading-relaxed text-gray-700">{t("hub.remoteBody")}</p>
          </Card>
        </Container>
      </Section>

      <Section background="navy" aria-labelledby="region-hub-close-heading">
        <Container width="narrow" className="text-center">
          <h2 id="region-hub-close-heading" className="mb-4 text-section-title text-balance text-white">
            {t("hub.closeTitle")}
          </h2>
          <p className="mx-auto mb-8 max-w-2xl text-lg leading-relaxed text-slate-300">{t("hub.closeBody")}</p>
          <Button href="/book" variant="white" size="lg" data-placement="region-hub-close">
            {home("close.button")}
          </Button>
        </Container>
      </Section>
    </>
  );
};
