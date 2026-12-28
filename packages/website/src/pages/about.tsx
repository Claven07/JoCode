import { Layers } from "../components/layers"
import { href, links } from "../site"

export function About() {
  return (
    <div class="wrap page">
      <h1 class="display page-title">About JoCode</h1>
      <p class="lead">
        JoCode is an open-source workspace for AI coding agents. Agents run against your projects with diff review, file
        navigation, terminal sessions and many model providers.
      </p>

      <section class="about-section split" aria-labelledby="origin">
        <h2 id="origin">Where the code comes from</h2>
        <div class="prose">
          <p>
            JoCode started on 4 December 2026 from a snapshot of{" "}
            <a href={links.upstream} class="link">
              OpenCode
            </a>
            's source code, without its Git history. It is maintained independently and is not affiliated with OpenCode
            or Anomaly Innovations, Inc.
          </p>
          <p>
            The original code is Copyright © 2025 opencode and used under the{" "}
            <a href={links.license} class="link">
              MIT License
            </a>
            . The upstream project's release notes are not JoCode releases.
          </p>
        </div>
      </section>

      <section class="about-section split" aria-labelledby="architecture">
        <div>
          <h2 id="architecture">How it is built</h2>
          <p class="mt-4 text-mist">
            A local server owns sessions and runs agents. Every interface talks to it through the same HTTP API. Runtime
            dependencies point one way: schema, then core and protocol, then server.
          </p>
        </div>
        <Layers />
      </section>

      <section class="about-section split" aria-labelledby="status">
        <h2 id="status">What it does not do yet</h2>
        <div class="prose">
          <ul>
            <li>No releases, installers or package-manager packages are published.</li>
            <li>Self-update is off, because no JoCode update feed exists.</li>
            <li>Windows builds are unsigned.</li>
            <li>Agents run shell commands without an operating-system sandbox.</li>
            <li>The native Rust client is a preview and does not ship.</li>
            <li>JoCode runs no hosted services. The service code in the repository is inherited and not deployed.</li>
          </ul>
          <p>
            <a href={href("/docs/getting-started")} class="link">
              Run it from source
            </a>
          </p>
        </div>
      </section>

      <section class="about-section split" aria-labelledby="notices">
        <h2 id="notices">Fonts on this site</h2>
        <div class="prose">
          <p>
            Headings and text use Instrument Sans, and code uses OpenMono, both under the SIL Open Font License (
            <a href={href("/fonts/InstrumentSans-OFL.txt")} class="link">
              Instrument Sans
            </a>
            ,{" "}
            <a href={href("/fonts/OpenMono-OFL.txt")} class="link">
              OpenMono
            </a>
            ).
          </p>
        </div>
      </section>
    </div>
  )
}
