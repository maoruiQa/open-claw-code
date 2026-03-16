import { describe, expect, test } from "vitest"

import { createDefaultConfig } from "../shared/default-config.js"
import { createAgentRegistry } from "./agent-registry.js"
import { ExecutionPolicy } from "./execution-policy.js"

describe("execution policy", () => {
  test("prevents claw-master from writing code", () => {
    const policy = new ExecutionPolicy(createAgentRegistry(createDefaultConfig()))

    expect(() => policy.assertCapability("claw-master", "write-repo")).toThrow(
      'claw-master cannot use capability "write-repo".',
    )
  })

  test("allows frontend agent to write code", () => {
    const policy = new ExecutionPolicy(createAgentRegistry(createDefaultConfig()))

    expect(() => policy.assertCapability("frontend-agent", "write-repo")).not.toThrow()
  })
})
