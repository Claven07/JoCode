# Services

These directories hold inherited deployment code for hosted services. Their deployment workflows run only for the
original upstream repository, so none of these services is deployed for JoCode, and JoCode does not operate them.
Runtime packages and clients live in `packages/`.

| Service              | Purpose                                                     | Deployment (inherited)        |
| -------------------- | ----------------------------------------------------------- | ----------------------------- |
| [`site`](./site)     | The upstream project's website and V2 docs                  | `deploy-site.yml`, `cf`       |
| [`legacy`](./legacy) | Deprecated V1 session-sharing and GitHub App token services | `deploy.yml`, `cf`            |
| [`data`](./data)     | The `/data` site, its OG images and sync                    | `deploy.yml`, `cf`            |
| [`update`](./update) | Release metadata and update selection                       | `deploy-update.yml`, Wrangler |
| [`files`](./files)   | Public file distribution at `/files/*`                      | `deploy-files.yml`, Wrangler  |

These directories are Bun workspaces. Run package commands from each service's
directory. Repository-wide Turbo commands discover them through `services/*`.
