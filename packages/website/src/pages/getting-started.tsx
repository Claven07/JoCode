import { For } from "solid-js"
import { CodeBlock } from "../components/code"
import { setups } from "../content/setup"
import { href, links } from "../site"

const sections = [
  { id: "requirements", title: "Requirements" },
  ...setups.map((setup) => ({ id: setup.id, title: setup.label })),
  { id: "models", title: "Connect a model" },
  { id: "configure", title: "Configure" },
  { id: "update", title: "Update" },
]

export function GettingStarted() {
  return (
    <div class="wrap page">
      <h1 class="display page-title">Getting started</h1>
      <p class="lead">
        JoCode has no releases, installers or package-manager packages yet, so you run it from a clone of the
        repository. These steps cover the terminal interface, the web app and the Windows CLI.
      </p>
      <div class="doc-layout">
        <nav aria-label="On this page" class="toc">
          <ul>
            <For each={sections}>
              {(section) => (
                <li>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              )}
            </For>
          </ul>
        </nav>
        <article class="prose">
          <section id="requirements">
            <h2>Require&shy;ments</h2>
            <ul>
              <li>Git.</li>
              <li>
                <a href={links.bun} class="link">
                  Bun
                </a>{" "}
                1.4.4 or newer, the version named in the repository's <code>package.json</code>.
              </li>
              <li>An account or API key for a model provider, or a local model server.</li>
            </ul>
          </section>

          <For each={setups}>
            {(setup) => (
              <section id={setup.id}>
                <h2>{setup.label}</h2>
                <div class="grid gap-4">
                  <For each={setup.blocks}>{(block) => <CodeBlock title={block.title} code={block.code} />}</For>
                </div>
                <p>{setup.note}</p>
              </section>
            )}
          </For>

          <section id="models">
            <h2>Connect a model</h2>
            <p>
              In the terminal interface, <code>/connect</code> adds a provider with an API key or a sign-in, and{" "}
              <code>/models</code> picks a model. Ollama, LM Studio and vLLM servers running on your machine are found
              automatically.
            </p>
            <p>
              By default JoCode also offers free models from a built-in hosted provider that JoCode does not run, and
              prompts to those models go to that provider. Set <code>JOCODE_DISABLE_FREE_MODELS=1</code> to turn them
              off.
            </p>
            <p>
              The list of providers and models is bundled, and the server refreshes it from a hosted catalog every few
              minutes without sending prompts or code. Set <code>JOCODE_DISABLE_MODELS_FETCH=1</code> to stop that.
            </p>
          </section>

          <section id="configure">
            <h2>Configure</h2>
            <p>
              Put <code>jocode.json</code> or <code>jocode.jsonc</code> in your project, or in{" "}
              <code>~/.config/jocode/</code> for every project. <code>bun dev debug paths</code> prints the folders
              JoCode uses, and <code>bun dev debug config</code> lists the configuration it loaded.
            </p>
            <p>
              By default JoCode asks only before reading <code>.env</code> files. To be asked before other actions, add{" "}
              <code>permissions</code> rules; see{" "}
              <a href={links.permissions} class="link">
                permissions and isolation
              </a>
              .
            </p>
            <CodeBlock
              title="jocode.json"
              language="json"
              code={`{
  "permissions": [
    { "action": "shell", "resource": "*", "effect": "ask" },
    { "action": "edit", "resource": "*", "effect": "ask" }
  ]
}`}
            />
          </section>

          <section id="update">
            <h2>Update</h2>
            <p>
              Self-update is off because JoCode has no update feed. Pull the latest source, run <code>bun install</code>{" "}
              again and rebuild if you installed the Windows executable.
            </p>
            <p>
              <a href={href("/docs")} class="link">
                Back to all documentation
              </a>
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}
