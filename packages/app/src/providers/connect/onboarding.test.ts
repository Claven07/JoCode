import { describe, expect, test } from "bun:test"
import { selectOnboardingState } from "./onboarding"

const DAY = 24 * 60 * 60 * 1000

describe("selectOnboardingState", () => {
  test("stays hidden while catalogs or persistence are still loading", () => {
    expect(
      selectOnboardingState({
        ready: false,
        anyConnection: false,
        modelCount: 0,
        dismissedAt: 0,
      }),
    ).toEqual({ visible: false, canDismiss: true, hasModels: false })

    expect(
      selectOnboardingState({
        ready: true,
        anyConnection: undefined,
        modelCount: 0,
        dismissedAt: 0,
      }),
    ).toEqual({ visible: false, canDismiss: true, hasModels: false })
  })

  test("stays hidden once a provider is connected and usable models exist", () => {
    expect(
      selectOnboardingState({
        ready: true,
        anyConnection: true,
        modelCount: 4,
        dismissedAt: 0,
      }),
    ).toEqual({ visible: false, canDismiss: true, hasModels: true })
  })

  test("stays visibly non-dismissible when zero usable models exist", () => {
    const now = 1_700_000_000_000
    expect(
      selectOnboardingState({
        ready: true,
        anyConnection: true,
        modelCount: 0,
        dismissedAt: now - DAY,
        now,
      }),
    ).toEqual({ visible: true, canDismiss: false, hasModels: false })
  })

  test("respects 30-day dismissal only when starter models are available", () => {
    const now = 1_700_000_000_000
    expect(
      selectOnboardingState({
        ready: true,
        anyConnection: false,
        modelCount: 2,
        dismissedAt: now - 5 * DAY,
        now,
      }),
    ).toEqual({ visible: false, canDismiss: true, hasModels: true })

    expect(
      selectOnboardingState({
        ready: true,
        anyConnection: false,
        modelCount: 2,
        dismissedAt: now - 31 * DAY,
        now,
      }),
    ).toEqual({ visible: true, canDismiss: true, hasModels: true })
  })
})
