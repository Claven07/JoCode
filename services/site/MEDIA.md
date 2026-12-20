# Site media

Large media in `public/` is listed in `media-manifest.txt`. Files matching `inBucket` in
`src/lib/media.ts` are served under `/files/site/2026-11` by the files service; this path remains
same-origin so the site can move without embedding a storage hostname.

JoCode does not yet have a provisioned files service, route, or R2 bucket. The site build must not
upload or proxy these assets to upstream OpenCode infrastructure. Local development can use a
JoCode-owned service by setting `JOCODE_FILES_PROXY_URL` to its origin. Uploads require an explicit
JoCode-owned `JOCODE_FILES_BUCKET`:

```sh
# Review the generated upload list without connecting to external infrastructure.
bun ./script/upload-media.ts

# After the JoCode files bucket exists and credentials are configured:
JOCODE_FILES_BUCKET=<jocode-bucket> bun ./script/upload-media.ts --run
```

`bun ./script/upload-media.ts --manifest` regenerates the local SHA-256 and size manifest without
needing a bucket. Do not run the upload command until the bucket is provisioned and owned by JoCode.

The currently tracked media includes inherited OpenCode brand, press, font, and product assets.
Those pages and paths are retired by the site middleware and are not JoCode product materials. A
JoCode media kit requires new, owner-approved assets before those paths can be published.
