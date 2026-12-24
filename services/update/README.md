# Update service

> [!IMPORTANT]
> **Status: inherited, not deployed for JoCode.** This Cloudflare Worker and its configuration are inherited code.
> They still target the original upstream deployment: the hosts in `src/index.ts`, the routes, Worker name, D1
> database and event stream in `wrangler.jsonc`, the Cloudflare Access team and audience, and the GitHub OIDC
> repository and owner IDs that may publish. `.github/workflows/deploy-update.yml` runs only for that upstream
> repository, so nothing in this repository deploys the service, and JoCode does not operate it.
>
> JoCode clients do not use this service. The JoCode CLI ships with no default update feed, rejects the upstream
> update hosts, and only checks an explicitly configured manifest URL (see
> [docs/release/WINDOWS_UPDATE_AND_UNINSTALL.md](../../docs/release/WINDOWS_UPDATE_AND_UNINSTALL.md)).

The rest of this document describes what the inherited code implements. `<host>` stands for a host listed in `hosts`
in `src/index.ts`; `wrangler.jsonc` and the pinned deploy target route only the first, production host.

## API

The update Worker serves all selected artifacts for a channel.

```sh
curl 'https://<host>/update/api/latest'
curl 'https://<host>/update/api/latest/cli'
curl 'https://<host>/update/api/latest/cli/npm'
```

The Worker serves only `/update/*` on its configured hosts; any other host or path returns 404.

## Desktop update feeds

Electron updater manifests are available at `/api/<channel>/desktop/<distribution>/<filename>`:

```sh
curl 'https://<host>/update/api/beta/desktop/<distribution>/latest-mac.yml'
```

Use `latest.yml` for Windows, `latest-mac.yml` for macOS, `latest-linux.yml` for Linux x64,
and `latest-linux-arm64.yml` for Linux ARM64. The distribution selects the stored download
URLs (`opencode` for the direct-download distribution, or `github`). Each manifest includes the selected artifact's version,
file URLs, SHA-512 checksums, sizes, and release date. Existing minimum-version selection
and `current`/User-Agent handling also apply to these feeds.

## Channel rollouts

Set each channel's rollout duration in hours on the admin page. All channels default
to `0` (immediate); fractional hours are supported. For example, `6` makes a release
available to roughly half of IPs after three hours and all IPs after six hours.

Eligibility uses the original publication time (`time_created`) and a SHA-256 hash
of the channel and Cloudflare's `CF-Connecting-IP`. Each IP keeps the same rollout
position across releases in that channel. Requests without this header wait for
the full duration. The retired `next` channel is not configurable; `/api/next`
remains a compatibility alias for `/api/beta`, including its rollout settings.

Until the active release is eligible, callers receive the newest eligible artifact
published before it, for the same name and distribution. This also handles overlapping
rollouts. Earlier inactive releases can be fallbacks, including manually deactivated
releases; releases newer than the active release cannot. If no eligible artifact
exists, it is omitted from listings and individual artifact requests return 404.

Minimum releases bypass rollout for clients that need them, and identified clients
are not sent a fallback below their configured minimum. Rollout applies to all JSON
endpoints and desktop manifests. Responses, including unavailable artifacts, are not cached.

Duration changes apply immediately to existing releases. Manual activation uses the
original publication time too; set the duration to `0` to make it immediate.
Apply the `0004_channel_rollout.sql` migration before deploying.

## Minimum releases

Each `latest` name/distribution can mark one retained artifact as `minimum`, independently
of its `active` artifact. Set or clear it from the admin page. Publishing a new active
release preserves the minimum marker. Preview build numbers reset, so `dev` and `beta`
cannot set a minimum and lookups ignore any existing preview minimum; the admin page
still lets you clear one.

Clients send their running version as `?current=<version>`. When `current` is absent, the service parses the
caller's User-Agent in the default `opencode/<channel>/<version>/cli` format, or an older `opencode/<version>`
format. The pattern in `src/index.ts` accepts only the `opencode/` prefix, so the JoCode CLI's
`jocode/<channel>/<version>/cli` User-Agent is not recognized.
The caller's channel comes from the default User-Agent, or from a preview version
such as `0.0.0-beta-18955` when that channel is absent. If an identified caller channel
differs from the requested channel, the service serves the active release without
applying the minimum. Historical `next` and `beta` count as the same channel.
A caller below the minimum receives that exact
artifact; callers at or above it receive the active artifact. An unparseable caller
version receives the minimum. Requests with neither version source receive the active
artifact. All three public API paths apply the same selection and use `Cache-Control:
no-store` because responses can depend on the User-Agent.

Version comparison uses semver, normalizing preview run numbers to numeric prerelease
identifiers and historical `next` versions to `beta`. The retired `/api/next`
channel transparently resolves to `beta` for older clients.

Choose a minimum that older clients can install and that can itself consume the active
release.

The admin pages (`/update/admin*`) are protected by a Cloudflare Access application. The Worker also verifies the
Access JWT (`Cf-Access-Jwt-Assertion` or the `CF_Authorization` cookie) against the Access team and audience
hardcoded in `src/index.ts` on every admin route and returns 403 without a valid one. Admin mutations log
the authenticated email.

The Worker has `workers_dev` and preview URLs disabled; it is exposed only through the
`/update` routes.

## Request logging

Every request reaching the Worker emits an unsampled event at request start to the
Cloudflare event stream bound as `EVENTS` (Pipelines). Events use
`source: "update"`, `type: "request"`, an ISO `timestamp`, and a `payload` containing
the method, path, `useragent`, `ip` (from Cloudflare's `CF-Connecting-IP` header),
country, and Cloudflare colo. The path is recorded without the `/update` prefix. Query strings, request bodies, cookies, and authorization
headers are not included. Response status and duration are not recorded.

Delivery runs in `waitUntil` without delaying the response. Delivery failures are
logged but do not fail requests or retry; this is not lossless audit logging.
Requests blocked before reaching the Worker are not recorded.

The stream ID in `wrangler.jsonc` belongs to the inherited upstream deployment's infrastructure. The stream is shared
across release channels because the update service has a single public deployment.

## Publishing

The inherited release workflow registers direct binary downloads under the `opencode` distribution after it
uploads every file to the public files bucket (see [services/files](../files/README.md)):

```sh
curl 'https://<host>/update/api/dev/cli/opencode'
curl 'https://<host>/update/api/dev/cli-node/opencode'
curl 'https://<host>/update/api/latest/desktop/opencode'
```

`metadata.files` maps each filename to its direct `/files/bin/<version>/<filename>` URL on the files host,
SHA-256 checksum, and byte size. Desktop records additionally contain `metadata.manifests`, with
the CDN URLs and SHA-512 checksums computed from the final signed files. Existing `npm`,
`github`, and `aur` distributions are published independently.

GitHub Actions publishes artifacts through `POST https://<host>/update/api/publish` using a short-lived OIDC token
whose audience is the `audience` identifier in `src/index.ts` (an identifier only; it is not a served hostname).
The Worker accepts only tokens signed by GitHub for the repository ID and owner ID hardcoded in `src/index.ts`,
which identify the upstream repository rather than `Claven07/JoCode`, from `.github/workflows/release.yml` and
environment `release`. Pushes to `dev` may publish only to `dev`; only a `workflow_dispatch` on `dev` (a versioned
release) may publish to `latest`, and `beta` publishes only to `beta`.

The package scripts apply migrations and deploy from this directory (`bun run db:migrate`, `bun run deploy`).
Do not run them for JoCode: they target the inherited Cloudflare resources.

## Before an independent JoCode deployment

Nothing in this repository is configured for a JoCode deployment of this service. A deployment of your own would
have to replace values that belong to the upstream deployment, including:

- The hosts in `src/index.ts`, and the routes, Worker name, D1 database and event stream in `wrangler.jsonc`. The
  complete pinned copy in `.github/release/targets/update/production/wrangler.json` is what
  `.github/release/deploy-update.sh` deploys, so it changes too.
- The Cloudflare Access team and audience in `src/index.ts`, which every admin route verifies.
- The GitHub OIDC checks in `validGitHubClaims` in `src/index.ts` (repository name, repository ID, owner ID and
  `workflow_ref`) and the `audience` constant. On the publishing side, `.github/release/lib.sh` writes the matching
  audience and publish endpoint.
- The User-Agent pattern in `lookup` in `src/index.ts`, so that JoCode clients are recognized.
- In `.github/workflows/deploy-update.yml`, the `github.repository` condition, the AWS role and the token issuer
  variable, plus a release workflow of your own that publishes to the service and a CLI update configuration that
  points to it.
