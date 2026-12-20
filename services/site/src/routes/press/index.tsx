import { Meta, Title } from "@solidjs/meta"
import { Site } from "~/component/site/site"
import { config } from "~/config"

export default function Press() {
  return (
    <Site page="press">
      <Title>JoCode press information</Title>
      <Meta name="description" content="JoCode press information has not been published yet." />
      <main data-component="press-unavailable" data-section="hero">
        <h1>JoCode press information</h1>
        <p>JoCode has not published company facts, press contacts, product screenshots, or a media kit.</p>
        <p>
          For current project information, see <a href={config.github.repoUrl}>the JoCode repository</a>.
        </p>
      </main>
    </Site>
  )
}
