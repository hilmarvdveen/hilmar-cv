import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/lib/seo";
import type { BlogService } from "../types";

type PostServiceLinkProps = {
  locale: Locale;
  service: BlogService;
};

const SERVICE_PATHS: Record<BlogService, string> = {
  frontend: "/services/frontend",
  fullstack: "/services/fullstack",
  designSystems: "/services/design-systems",
  consulting: "/services/consulting",
};

export function PostServiceLink({ locale, service }: PostServiceLinkProps) {
  const t = useTranslations("blog");
  const services = useTranslations("services.main.services");

  return (
    <Link
      href={SERVICE_PATHS[service]}
      locale={locale}
      className="inline-flex min-h-6 items-center rounded-md font-semibold text-emerald-300 underline underline-offset-4 hover:text-white focus-ring-on-dark"
      data-placement="blog-article-service"
    >
      {t("cta.service", { service: services(`${service}.title`) })}
    </Link>
  );
}
