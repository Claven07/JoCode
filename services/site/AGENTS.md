# JoCode site instructions

Read `DESIGN.md` before changing site UI or copy. Keep the current layout and interaction behavior;
identity remediation is not a visual redesign.

## Public identity

- Use JoCode for product identity. Do not claim hosted services, subscriptions, mobile or desktop
  releases, installers, company ownership, social accounts, or release infrastructure that JoCode
  has not supplied.
- The active `/docs` page is JoCode source setup. `/v1/docs` is retained historical documentation,
  marked noindex. Do not link current JoCode users to it as current product guidance.
- Product marketing, the inherited voice assistant, and Console funnel are disabled until their
  content and infrastructure are JoCode-owned.
- Site, worker, social, and files-service origins must come from explicit `JOCODE_*` configuration.
  Never default to OpenCode domains, buckets, release endpoints, or repositories.
- Old OAuth metadata, persisted browser keys, and inherited API routes are compatibility contracts.
  Change them only with a coordinated migration and a stable JoCode endpoint.

## Pages and metadata

- Keep the sitemap, `llms.txt`, search, page Markdown, and public route behavior in sync. Pages that
  return `410` must not appear in the sitemap or LLM indexes.
- Use the JoCode repository in structured data, GitHub API calls, and source links.
- Do not publish inherited brand, press, legal, product, screenshot, or media assets as JoCode
  materials. New assets need JoCode ownership and review.

## Media and infrastructure

- `mediaUrl()` points to the same-origin JoCode files route. Local proxying requires
  `JOCODE_FILES_PROXY_URL`; uploads require an explicit JoCode-owned `JOCODE_FILES_BUCKET`.
- Keep deployment paths disabled until the JoCode site and files service are provisioned. Never
  retarget an inherited worker to a JoCode hostname without replacing its bindings, account IDs,
  storage, secrets, and deployment workflow.

## Verification

- Run `bun test` and `bun run typecheck` from `services/site` for site changes.
- Run `bun run build` only with the required JoCode site-domain configuration. It writes generated
  site output and must not be treated as a deployment check when infrastructure is absent.
