import type { ElectronNative } from "../preload/types"

declare global {
  interface ImportMetaEnv {
    readonly JOCODE_TEST_ONBOARDING: boolean
  }

  interface Window {
    electron: ElectronNative
  }
}
