import { Meta, Title } from "@solidjs/meta"
import { Site } from "~/component/site/site"
import { config } from "~/config"

export default function Product() {
  return (
    <Site page="products">
      <Title>JoCode products</Title>
      <Meta name="description" content="Run JoCode from source and follow the repository for release availability." />
      <main data-component="product-unavailable" data-section="hero">
        <h1>JoCode</h1>
        <p>JoCode is available as source code. Release installers, mobile apps, hosted services, and package-manager artifacts have not been published.</p>
        <p>
          To run JoCode from source, follow the <a href={`${config.github.repoUrl}#development`}>repository development instructions</a>.
        </p>
        <p>
          <a href={`${config.github.repoUrl}/releases`}>Check JoCode releases</a>
        </p>
      </main>
    </Site>
  )
}
