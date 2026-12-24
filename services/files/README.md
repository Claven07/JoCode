# Public Files

> [!IMPORTANT]
> **Status: inherited, not deployed for JoCode.** The Worker names, R2 buckets and routes in `wrangler.jsonc` belong to
> the original upstream deployment, and `.github/workflows/deploy-files.yml` runs only for that upstream repository.
> Nothing in this repository deploys the service, and JoCode does not host release files through it. Do not run the
> deploy commands below for JoCode.

Each environment has one R2 bucket, a Worker, and a `/files/*` route on its domain. `wrangler.jsonc` defines a
`dev` and a `production` environment, each with its own bucket, Worker and host. `<host>` below stands for an
environment's host.

The Worker removes `/files/` and URL-decodes the remaining path to obtain the R2
object key. For example:

```text
R2 key: releases/1.0.0/<artifact>.tar.gz
URL:    https://<host>/files/releases/1.0.0/<artifact>.tar.gz

R2 key: videos/demo.mp4
URL:    https://<host>/files/videos/demo.mp4
```

## Deployment

Wrangler bundles and deploys the Worker, its R2 binding, and its path route.
`wrangler.jsonc` defines the `dev` and `production` environments. Their routes
use the existing proxied stage hostnames and take precedence over broader website
routes.

```bash
bun typecheck
bun run build
bun run deploy --env dev
bun run deploy --env production
```

The configured buckets already exist in the inherited upstream account. A fresh environment needs its own bucket
(`bunx wrangler r2 bucket create <bucket-name>`) and a matching environment in `wrangler.jsonc`.

`.github/workflows/deploy-files.yml` deploys on every push to the `dev` and `production` branches (and on manual
dispatch) of the upstream repository. Its `files-build` job typechecks and bundles the Worker with no secrets. Its
`files-deploy` job assumes an AWS role over GitHub OIDC, mints a short-lived Cloudflare token for the stage with
`.github/release/cloudflare-token.sh` (no long-lived `CLOUDFLARE_API_TOKEN` GitHub secret is used), and runs
`.github/release/deploy-files.sh`. That script deploys the complete pinned `wrangler.json` in
`.github/release/targets/files/<stage>/` with the pinned wrangler CLI, not `wrangler.jsonc`, so the Worker name,
route, bucket and variables cannot come from the build artifact.

Whichever Cloudflare token deploys the Worker needs Workers Scripts and Workers Routes write permissions, plus zone
read access. Creating buckets and uploading objects also requires R2 write access.

## Uploading

Upload through the R2 dashboard or its S3-compatible API using bucket-scoped
credentials. Store objects without a `files/` prefix. The public Worker accepts
only `GET`, `HEAD`, and CORS `OPTIONS`; upload access remains with authenticated
R2 clients. There is no bucket listing or directory index.

Set HTTP metadata when uploading:

- `Content-Type`: the actual media type, such as `video/mp4`, `image/png`, or
  `application/gzip`. Missing types default to `application/octet-stream`.
- `Content-Disposition`: use `attachment; filename="..."` when a file should
  download rather than display inline.
- `Cache-Control`: defaults to `public, max-age=3600` (one hour), or a year
  (`immutable`) under `site/`, whose files never change in place. Use
  `public, max-age=31536000, immutable` for versioned/content-addressed files,
  and a short TTL or `no-store` for mutable pointers such as `latest.json`.

The Worker preserves the object's HTTP metadata, returns ETag and Last-Modified
validators, supports conditional GET/HEAD, and streams single byte ranges for
video seeking and download resumption, including If-Range. Unsupported or
malformed range formats fall back to a full response. Public CORS allows these
files to be consumed from other origins.

## Release Binaries

The inherited `release` workflow (`.github/workflows/release.yml`, which runs only for the upstream repository)
uploads release files. Its `publish-cli` and `publish-desktop` jobs run in the `release` environment,
check out only `.github/release/`, and never execute repository code:
`publish-cli.sh` and `publish-desktop.sh` upload verified, signed build artifacts
to the production bucket for every release channel:

```text
R2 key: bin/0.0.0-dev-123/<cli-archive>.tar.gz
URL:    https://<host>/files/bin/0.0.0-dev-123/<cli-archive>.tar.gz

R2 key: bin/2.0.0/<desktop-installer>.dmg
URL:    https://<host>/files/bin/2.0.0/<desktop-installer>.dmg
```

CLI and Node CLI archives contain the standalone executable at their root.
Linux uses `.tar.gz`; macOS and Windows use `.zip`. Desktop uploads keep their
electron-builder filenames and include `.app.tar.gz` bundles.

The jobs derive S3 credentials from the short-lived Cloudflare token that `.github/release/cloudflare-token.sh`
mints for the release role (the token's ID is the access key ID, and the SHA-256 of the token is the secret access
key), and set the content type, download filename, and immutable cache headers.

They register `cli`, `cli-node` (dev builds), and `desktop` (beta and versioned
releases) with the update service's direct-download distribution (see [services/update](../update/README.md)),
each only after all of its files have uploaded. Every `metadata.files` entry contains the direct CDN `url`, SHA-256
checksum, and byte size. Desktop `metadata.manifests` use those CDN URLs with
SHA-512 checksums computed from the final signed files.

## Caching

Complete GET responses up to 512 MiB are cached through the Workers Cache API
at the serving Cloudflare location, subject to object Cache-Control. Cached
complete objects can also satisfy range requests. Cold range requests stream
only the requested bytes from R2 and do not populate the cache. Larger objects
stream from R2. This cache does not use Tiered Cache.

Query strings are retained in cache keys but do not change the R2 key. Cookies
and authorization do not affect public file contents. Replacing/deleting an R2
object does not purge an already-cached response: use versioned keys, wait for
the TTL, or purge the public URL through Cloudflare. Request `Cache-Control:
no-cache` bypasses the cache for revalidation.

## Verification

After uploading an object, check its full response, metadata, and byte ranges:

```bash
curl -I https://<host>/files/videos/demo.mp4
curl --fail -H 'Range: bytes=0-31' -D - \
  https://<host>/files/videos/demo.mp4 -o /dev/null
```

Expect `200` for HEAD and `206` with `Content-Range` for the range request. A
missing key returns `404`, unsupported methods return `405`, and matching
If-None-Match/If-Modified-Since requests return `304`.

## Before an independent JoCode deployment

Nothing in this repository is configured for a JoCode deployment of this service. A deployment of your own would have
to replace values that belong to the upstream deployment:

- The Worker names, R2 buckets, routes and hosts of both environments in `wrangler.jsonc`, and their complete pinned
  copies in `.github/release/targets/files/<stage>/wrangler.json`, which is what `deploy-files.sh` deploys.
- In `.github/workflows/deploy-files.yml`, the `github.repository` condition, the AWS role it assumes and the
  `CLOUDFLARE_TOKEN_URL` variable for the token issuer. `.github/release/cloudflare-token.sh` also holds a default
  issuer URL and account ID, and `stage_account` in `.github/release/lib.sh` maps each stage to a Cloudflare account ID.
- For release uploads, the file URLs and the update server endpoints written in `.github/release/lib.sh` and the
  `publish-*.sh` scripts.
