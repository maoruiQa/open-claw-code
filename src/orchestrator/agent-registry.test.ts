import { describe, expect, test } from "vitest"

import { createDefaultConfig } from "../shared/default-config.js"
import { createAgentRegistry } from "./agent-registry.js"

describe("agent registry", () => {
  test("uses requested default models", () => {
    const registry = createAgentRegistry(createDefaultConfig())

    expect(registry.get("frontend-agent")?.defaultModel).toBe("anthropic/claude-sonnet-4.6")
    expect(registry.get("explore-agent")?.defaultModel).toBe("openai/gpt-5.4-mini")
    expect(registry.get("backend-agent")?.defaultModel).toBe("openai/gpt-5.4")
    expect(registry.get("review-agent")?.defaultModel).toBe("openai/gpt-5.4")
  })
})
