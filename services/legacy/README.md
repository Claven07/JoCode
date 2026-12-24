# Legacy (deprecated)

> [!IMPORTANT]
> **Status: inherited, not deployed for JoCode.** The Worker names, hostnames and secret locations in
> `cloudflare.config.ts` and `.github/workflows/deploy.yml` belong to the original upstream deployment, and the
> `legacy-build` and `legacy-deploy` jobs in that workflow run only for the upstream repository. JoCode does not
> operate these services.

> **Deprecated.** What is left of V1's hosted services. Don't add features here.

One Worker that answers by hostname (see `cloudflare.config.ts` for the configured hostnames):

- The retired session-sharing hosts (production and development). Session sharing has been retired, and V2 has no
  sharing. They serve the "Session sharing has been discontinued" page, and the old `/api/share` endpoints still
  answer so V1 clients keep working (`src/share.ts`).
- The production API host exchanges a GitHub Actions OIDC token for a GitHub App installation token for the V1
  GitHub Action (`POST /exchange_github_app_token`, `src/api.ts`). The dev endpoint returns 503.

`cloudflare.config.ts` defines the Worker. CI does not run `deploy:dev` or `deploy:production`. On pushes to `dev` and
`production` (and manual dispatch), the `legacy-build` job in `.github/workflows/deploy.yml` runs
`cf build --mode <stage>` with no secrets, and the `legacy-deploy` job runs `.github/release/deploy-legacy.sh`. That
script refuses an artifact whose Worker config differs from the pinned copies in
`.github/release/targets/legacy/<stage>/`, and deploys those pinned copies with the pinned `cf` CLI. The production
deploy reads the `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY` Worker secrets from the upstream deployment's AWS
Secrets Manager and uploads them with `--secrets-file`; the dev deploy uploads no secrets.

```bash
bun run typecheck
bun test
```
