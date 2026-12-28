import { For, type JSX } from "solid-js"
import webNarrow from "../assets/web-session-narrow.webp"
import webWideSmall from "../assets/web-session-wide-1180.webp"
import webWide from "../assets/web-session-wide-2360.webp"
import { CodeBlock } from "../components/code"
import { GitHubIcon } from "../components/icons"
import { Layers } from "../components/layers"
import { SessionReplay } from "../components/session-replay"
import { SetupTabs } from "../components/setup-tabs"
import { href, links } from "../site"

export function Home() {
  return (
    <>
      <section class="hero wrap" aria-labelledby="hero-title">
        {/* The soft hyphens give long words a clean break when enlarged text no longer fits on one line. */}
        <h1 id="hero-title" class="display hero-title">
          Your code. Your work&shy;flow. <br class="max-md:hidden" />
          Your intel&shy;li&shy;gence.
        </h1>
        <p class="lead">
          JoCode is an open-source AI coding agent for developers who want control over their coding workflow. It runs
          on your machine, works with the model you choose and checks each tool action against your permission rules.
        </p>
        <div class="mt-8 flex flex-wrap gap-3">
          <a href="#product" class="button button-primary">
            Explore JoCode
          </a>
          <a href={links.repository} class="button button-secondary">
            <GitHubIcon />
            View on GitHub
          </a>
        </div>
        <p class="mt-4 text-sm text-fog">
          No releases yet.{" "}
          <a href="#get-started" class="link">
            Run it from source with Bun.
          </a>
        </p>
      </section>

      <section id="product" class="wrap pb-24" aria-labelledby="product-title">
        <h2 id="product-title" class="mb-5 text-lg font-semibold">
          One real session, from a bug report to passing tests
        </h2>
        <SessionReplay />
      </section>

      <section id="clients" class="section" aria-labelledby="clients-title">
        <div class="wrap">
          <div class="split">
            <h2 id="clients-title" class="display section-title">
              One server, terminal or browser
            </h2>
            <p class="text-mist">
              JoCode runs a local server that keeps your sessions. The terminal interface and the web app connect to it,
              so the session above also opens in a browser, diff included.
            </p>
          </div>
          <ol class="flow" aria-label="How the pieces connect">
            <li>
              <strong>Your interface</strong>
              <span>Terminal interface or web app</span>
            </li>
            <li>
              <strong>Local JoCode server</strong>
              <span>Runs agents, applies permission rules and stores sessions</span>
            </li>
            <li>
              <strong>Model provider</strong>
              <span>The one you connect receives your prompts and code context</span>
            </li>
          </ol>
          <figure class="web-figure">
            <img
              class="web-wide"
              src={webWide}
              srcset={`${webWideSmall} 1180w, ${webWide} 2360w`}
              sizes="(min-width: 1200px) 1100px, 92vw"
              width="2360"
              height="1640"
              loading="lazy"
              decoding="async"
              alt="The JoCode web app showing the same session, with the diff of src/limiter.ts open"
            />
            <img
              class="web-narrow"
              src={webNarrow}
              width="800"
              height="1560"
              loading="lazy"
              decoding="async"
              alt="The JoCode web app in a narrow window, with Session and Changes tabs"
            />
            <figcaption class="text-sm text-fog">The same session in the web app, wide and narrow.</figcaption>
          </figure>
        </div>
      </section>

      <section id="features" class="section" aria-labelledby="features-title">
        <div class="wrap">
          <h2 id="features-title" class="display section-title mb-12">
            What JoCode does
          </h2>

          <Feature
            title="Permission rules you write"
            aside={
              <CodeBlock
                title="jocode.json"
                language="json"
                code={`{
  "permissions": [
    {
      "action": "shell",
      "resource": "git push *",
      "effect": "ask"
    },
    {
      "action": "edit",
      "resource": "*.lock",
      "effect": "deny"
    }
  ]
}`}
              />
            }
          >
            <p>
              Every tool action is checked against an ordered list of rules. The last rule that matches decides whether
              to allow it, ask you or deny it.
            </p>
            <p>
              Out of the box, JoCode asks only before reading <code>.env</code> files and allows everything else, shell
              commands included. Add rules where you want a prompt. There is no OS sandbox: approved commands run under
              your user account.
            </p>
            <p>
              <a href={links.permissions} class="link">
                Read how permissions and isolation work
              </a>
            </p>
          </Feature>

          <Feature
            title="Your models, your keys"
            aside={
              <CodeBlock
                title="jocode.json: an OpenAI-compatible endpoint"
                language="json"
                code={`{
  "model": "mylab/qwen",
  "providers": {
    "mylab": {
      "name": "My endpoint",
      "package": "aisdk:@ai-sdk/openai-compatible",
      "settings": {
        "baseURL": "https://llm.example.com/v1",
        "apiKey": "{env:LLM_API_KEY}"
      },
      "models": { "qwen": { "name": "Qwen" } }
    }
  }
}`}
              />
            }
          >
            <p>
              Connect providers from the{" "}
              <a href={links.modelsDev} class="link">
                models.dev
              </a>{" "}
              catalog with an API key, sign in with a ChatGPT, GitHub Copilot or SuperGrok account, or use a local
              server. Ollama, LM Studio and vLLM are discovered automatically.
            </p>
            <p>
              By default JoCode also offers free models from a built-in hosted provider that JoCode does not run, and
              prompts to those models go to that provider. Set <code>JOCODE_DISABLE_FREE_MODELS=1</code> to turn them
              off.
            </p>
          </Feature>

          <Feature
            title="Build, plan and delegate"
            aside={
              <dl class="rows">
                <div>
                  <dt>
                    <code>build</code>
                  </dt>
                  <dd>Reads, edits and runs commands.</dd>
                </div>
                <div>
                  <dt>
                    <code>plan</code>
                  </dt>
                  <dd>Explores and plans. It cannot edit your files.</dd>
                </div>
                <div>
                  <dt>
                    <code>@general</code>
                  </dt>
                  <dd>A subagent for multi-step searches and parallel tasks.</dd>
                </div>
              </dl>
            }
          >
            <p>
              Switch agents with <kbd>Shift</kbd> <kbd>Tab</kbd> in the terminal, or <kbd>Ctrl</kbd> <kbd>.</kbd> in the
              web app (<kbd>⌘</kbd> <kbd>.</kbd> on macOS).
            </p>
            <p>Plan mode blocks file edits. Shell commands still follow your permission rules.</p>
          </Feature>

          <Feature
            title="The tools a coding agent needs"
            aside={
              <dl class="rows rows-compact">
                <For each={tools}>
                  {(tool) => (
                    <div>
                      <dt>
                        <code>{tool[0]}</code>
                      </dt>
                      <dd>{tool[1]}</dd>
                    </div>
                  )}
                </For>
              </dl>
            }
          >
            <p>
              Agents read, search and edit your files, run shell commands and fetch web pages. Every step is recorded in
              the session history, so you can read back what happened.
            </p>
          </Feature>

          <Feature
            title="Extend it"
            aside={
              <div class="grid gap-4">
                <CodeBlock
                  title="Project files"
                  code={`your-project/
├─ jocode.json     rules, providers, MCP servers
└─ .jocode/
   ├─ agents/      your agents
   ├─ commands/    your slash commands
   └─ skills/      your skills`}
                />
                <CodeBlock
                  title="jocode.json: an MCP server and formatters"
                  language="json"
                  code={`{
  "mcp": {
    "servers": {
      "docs": {
        "type": "remote",
        "url": "https://mcp.example.com/mcp"
      }
    }
  },
  "formatter": true
}`}
                />
              </div>
            }
          >
            <p>
              Connect MCP servers, local or remote. Add your own agents, commands and skills as files in your project,
              and install plugins with <code>jocode plugin add</code>.
            </p>
            <p>
              Turn on formatters and edited files are formatted with tools such as Prettier, Biome, Ruff or
              clang-format.
            </p>
          </Feature>

          <Feature
            title="Schedule work"
            aside={
              <dl class="rows">
                <div>
                  <dt>Once</dt>
                  <dd>
                    <code>in 10 minutes</code>, or a date and time
                  </dd>
                </div>
                <div>
                  <dt>Every</dt>
                  <dd>
                    <code>2 hours</code>
                  </dd>
                </div>
                <div>
                  <dt>Cron</dt>
                  <dd>
                    <code>0 9 * * 1-5</code>
                  </dd>
                </div>
                <div>
                  <dt>Event</dt>
                  <dd>An event from a connected MCP server</dd>
                </div>
              </dl>
            }
          >
            <p>
              Ask the agent to run a prompt or a script later. An automation runs once, on an interval, on a cron
              schedule or when an MCP server sends an event.
            </p>
          </Feature>

          <Feature
            title="Script it and connect it"
            aside={
              <CodeBlock
                title="Command line"
                code={`jocode run "Summarize the changes on this branch"
jocode serve
jocode pair
jocode acp`}
              />
            }
          >
            <p>
              Run a single prompt from a script, serve the HTTP API, pair a browser with your server, or connect an
              editor that speaks the Agent Client Protocol.
            </p>
            <p class="text-sm text-fog">
              From source, type <code>bun dev</code> in place of <code>jocode</code>.
            </p>
          </Feature>
        </div>
      </section>

      <section id="get-started" class="section" aria-labelledby="start-title">
        <div class="wrap split">
          <div>
            <h2 id="start-title" class="display section-title">
              Get started
            </h2>
            <p class="mt-5 text-mist">
              JoCode has no releases, installers or package-manager packages yet. Run it from source with Git and{" "}
              <a href={links.bun} class="link">
                Bun
              </a>{" "}
              1.4.4 or newer.
            </p>
            <ol class="steps">
              <li>
                <strong>Get the source</strong>
                <span>Clone the repository and install its dependencies.</span>
              </li>
              <li>
                <strong>Connect a model</strong>
                <span>Add an API key, sign in or start a local model server.</span>
              </li>
              <li>
                <strong>Work on a project</strong>
                <span>Point JoCode at your code, or at its own source and contribute.</span>
              </li>
            </ol>
            <p class="mt-6">
              <a href={href("/docs/getting-started")} class="link">
                Read the full setup guide
              </a>
            </p>
          </div>
          <SetupTabs />
        </div>
      </section>

      <section id="developers" class="section" aria-labelledby="developers-title">
        <div class="wrap split">
          <div class="grid content-start gap-5 text-mist">
            <h2 id="developers-title" class="display section-title text-chalk">
              Built to be read and changed
            </h2>
            <p>
              The agent loop, server, terminal interface, web and desktop apps and plugin API live in one TypeScript
              workspace built on Bun.
            </p>
            <p>
              The client and SDK packages let your own code drive JoCode, though neither is published to npm yet.
              Plugins can add tools, agents, commands, skills and model providers.
            </p>
            <p>
              <code>bun run check</code> lints and type-checks the whole workspace, and each package runs its own tests.
            </p>
            <p>
              <a href={links.contributing} class="link">
                Read the contributing guide
              </a>
            </p>
          </div>
          <Layers />
        </div>
      </section>

      <section id="open-source" class="section" aria-labelledby="open-title">
        <div class="wrap split">
          <h2 id="open-title" class="display section-title">
            Open source under the MIT License
          </h2>
          <div class="grid gap-5 text-mist">
            <p>
              JoCode started on 4 December 2026 from a snapshot of{" "}
              <a href={links.upstream} class="link">
                OpenCode
              </a>
              's source and is maintained independently. It is not affiliated with OpenCode or Anomaly Innovations, Inc.
              The original code is Copyright © 2025 opencode, used under the MIT License.
            </p>
            <ul class="link-list">
              <li>
                <a href={links.repository}>Source code on GitHub</a>
              </li>
              <li>
                <a href={links.issues}>Report a bug or request a feature</a>
              </li>
              <li>
                <a href={links.contributing}>Contribute a change</a>
              </li>
              <li>
                <a href={links.security}>Report a security issue</a>
              </li>
              <li>
                <a href={links.license}>Read the license</a>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}

const tools = [
  ["read", "Read files and folders"],
  ["write", "Write files"],
  ["edit", "Replace text in a file"],
  ["patch", "Add, change and delete files"],
  ["glob", "Find files by name"],
  ["grep", "Search file contents"],
  ["shell", "Run commands"],
  ["webfetch", "Fetch a web page"],
  ["websearch", "Search with Exa, Tavily or another provider"],
  ["question", "Ask you a question"],
  ["skill", "Load a skill's instructions"],
  ["subagent", "Hand work to another agent"],
]

function Feature(props: { title: string; children: JSX.Element; aside: JSX.Element }) {
  return (
    <article class="feature">
      <div class="feature-text">
        <h3>{props.title}</h3>
        {props.children}
      </div>
      <div class="min-w-0">{props.aside}</div>
    </article>
  )
}
