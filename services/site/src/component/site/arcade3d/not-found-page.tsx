import { Meta, Title } from "@solidjs/meta"
import { HttpStatusCode } from "@solidjs/start"
import { Site } from "../site"
import { ShareMeta } from "~/component/share-meta"
import { useI18n } from "~/context/i18n"
import { ogImage } from "~/lib/og"

/**
 * Keep the error page inside JoCode's normal site shell and return a plain local page when no route matches.
 */
export function NotFoundPage(props: { title: string; status: number }) {
  const i18n = useI18n()

  return (
    <Site page="404">
      <Title>{props.title}</Title>
      <Meta name="robots" content="noindex" />
      <ShareMeta
        title={props.title}
        description="The page you followed isn't here."
        image={ogImage("/404")}
        englishOnly
      />
      <HttpStatusCode code={props.status} />
      <section data-page="not-found" data-funnel-surface="www-404">
        <h1>{i18n.t("notFound.heading")}</h1>
        <a href="/" aria-label={i18n.t("nav.logoHome")}>{i18n.t("nav.logoHome")}</a>
      </section>
    </Site>
  )
}
