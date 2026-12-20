# JoCode site

`services/site` contains JoCode's source-information website and the source setup page at `/docs`.
It does not publish installers, package-manager artifacts, hosted model services, or a production
website until JoCode-owned infrastructure is configured.

## Develop

From this directory, run `bun run dev`. The dev server listens on port 3001. Large media has no
default upstream proxy; set `JOCODE_FILES_PROXY_URL` only to a JoCode-owned files service origin.

## Build and deploy

`bun run build` builds the site and checks its generated pages. A production build requires
`VITE_JOCODE_SITE_URL` to match the configured JoCode worker domain. Deployment also requires
`JOCODE_SITE_DEV_DOMAIN` or `JOCODE_SITE_PRODUCTION_DOMAIN` and `JOCODE_CF_ACCOUNT_ID`.

Do not deploy until the site domain, Cloudflare zone, files service, and release dependencies are
owned and configured for JoCode. The site config rejects the known upstream OpenCode domains.

## GitHub data

The site reads public repository data from the JoCode repository configured in `src/config.ts`.
`script/github-snapshot.ts` can refresh the development snapshot with an optional `GITHUB_TOKEN`.
Never commit a token.

## Documentation

The active `/docs` page explains source setup. `/v1/docs` is retained as noindex historical
documentation and must not be presented as current JoCode guidance. Old product, legal, release,
brand, and press pages return `410` until JoCode publishes its own materials.
