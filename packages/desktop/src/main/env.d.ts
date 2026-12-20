interface ImportMetaEnv {
  readonly JOCODE_CHANNEL: string
  readonly JOCODE_VERSION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
