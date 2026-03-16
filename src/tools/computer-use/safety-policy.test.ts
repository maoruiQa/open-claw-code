import { describe, expect, test } from "vitest"

import { evaluateComputerUseAction } from "./safety-policy.js"

describe("computer-use safety policy", () => {
  test("marks risky actions for confirmation", () => {
    const decision = evaluateComputerUseAction(
      { type: "delete-file", target: "C:/temp/file.txt" },
      { requireConfirmationForRiskyActions: true },
    )

    expect(decision.allowed).toBe(false)
    expect(decision.requiresConfirmation).toBe(true)
  })

  test("allows reversible actions", () => {
    const decision = evaluateComputerUseAction(
      { type: "take-screenshot" },
      { requireConfirmationForRiskyActions: true },
    )

    expect(decision.allowed).toBe(true)
    expect(decision.requiresConfirmation).toBe(false)
  })
})
