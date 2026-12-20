import { Meta, Title } from "@solidjs/meta"
import { Site } from "~/component/site/site"
import { config } from "~/config"

export default function Brand() {
  return (
    <Site page="brand">
      <Title>JoCode brand assets</Title>
      <Meta name="description" content="JoCode's official brand assets have not been published yet." />
      <main data-component="brand-unavailable" data-section="hero">
        <h1>JoCode brand assets</h1>
        <p>JoCode does not have a published logo pack or brand guide yet.</p>
        <p>
          The JoCode source repository is the current reference for project identity: <a href={config.github.repoUrl}>JoCode on GitHub</a>.
        </p>
      </main>
    </Site>
  )
}
