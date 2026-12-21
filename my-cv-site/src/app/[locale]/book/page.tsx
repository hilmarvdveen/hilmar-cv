import { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BookingForm, BookingFormProvider } from "@/features/booking";
import { Section } from "@/components/Section";
import { Container } from "@/components/Container";
import { SEOFactory } from "@/lib/seo";
import type { Locale } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seoData = SEOFactory.booking(locale as Locale);
  return seoData.metadata;
}

export default async function BookPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "booking" });
  const seoData = SEOFactory.booking(locale as Locale);
  const facts = t.raw("hero.facts") as string[];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: seoData.structuredData,
        }}
      />

      <Section
        background="navy"
        padding="default"
        className="py-5 sm:py-6"
        aria-labelledby="book-heading"
      >
        <Container className="lg:flex lg:items-center lg:justify-between lg:gap-10">
          <div>
            <h1
              id="book-heading"
              className="text-lg font-extrabold tracking-tight text-white text-balance sm:text-section-title"
            >
              {t("hero.title")}
            </h1>
            <p className="mt-1 hidden text-base leading-relaxed text-slate-300 sm:block">
              {t("hero.description")}
            </p>
          </div>
          <ul className="mt-4 hidden flex-shrink-0 flex-wrap gap-2 sm:flex lg:mt-0">
            {facts.map((fact) => (
              <li
                key={fact}
                className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-sm font-medium text-slate-100"
              >
                {fact}
              </li>
            ))}
          </ul>
        </Container>
      </Section>

      <Section
        background="light"
        padding="compact"
        className="pt-6"
        id="booking-form"
        aria-labelledby="booking-step-heading"
      >
        <Container>
          <BookingFormProvider>
            <BookingForm />
          </BookingFormProvider>
        </Container>
      </Section>
    </>
  );
}
