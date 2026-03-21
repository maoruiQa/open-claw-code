import { describe, expect, test } from "vitest"

import { backendAgent } from "../agents/backend-agent/agent.js"
import { clawMasterAgent } from "../agents/claw-master/agent.js"
import { computerUseAgent } from "../agents/computer-use-agent/agent.js"
import { exploreAgent } from "../agents/explore-agent/agent.js"
import { frontendAgent } from "../agents/frontend-agent/agent.js"
import { researchAgent } from "../agents/research-agent/agent.js"
import { createDefaultConfig } from "./default-config.js"
import { buildAgentToolConfig, buildOpenCodeMcpConfig } from "./mcp-config.js"

describe("mcp config", () => {
  test("builds builtin MCP servers", () => {
    const config = createDefaultConfig()
    const mcp = buildOpenCodeMcpConfig(config)

    expect(mcp).toEqual(
      expect.objectContaining({
        context7: expect.objectContaining({
          type: "remote",
          url: "https://mcp.context7.com/mcp",
        }),
        playwright: expect.objectContaining({
          type: "local",
          command: ["npx", "-y", "@playwright/mcp@latest"],
        }),
        tavily: expect.objectContaining({
          type: "remote",
          url: "https://mcp.tavily.com/mcp/",
        }),
      }),
    )
  })

  test("exposes claw tools to the primary agent and keeps delegate off subagents", () => {
    const config = createDefaultConfig()

    expect(buildAgentToolConfig(clawMasterAgent, config, config.agents["claw-master"])?.claw_delegate_task).toBe(true)
    expect(buildAgentToolConfig(backendAgent, config, config.agents["backend-agent"])?.claw_delegate_task).toBe(false)
  })

  test("maps MCP tools by agent role", () => {
    const config = createDefaultConfig()

    const frontendTools = buildAgentToolConfig(frontendAgent, config, config.agents["frontend-agent"]) ?? {}
    const researchTools = buildAgentToolConfig(researchAgent, config, config.agents["research-agent"]) ?? {}
    const computerUseTools = buildAgentToolConfig(computerUseAgent, config, config.agents["computer-use-agent"]) ?? {}
    const exploreTools = buildAgentToolConfig(exploreAgent, config, config.agents["explore-agent"]) ?? {}

    expect(frontendTools["playwright_*"]).toBe(true)
    expect(frontendTools["context7_*"]).toBe(true)
    expect(frontendTools["tavily_*"]).toBeUndefined()

    expect(researchTools["context7_*"]).toBe(true)
    expect(researchTools["tavily_*"]).toBe(true)
    expect(researchTools["playwright_*"]).toBeUndefined()

    expect(computerUseTools["playwright_*"]).toBe(true)
    expect(computerUseTools.claw_desktop_status).toBe(true)
    expect(computerUseTools.claw_desktop_click).toBe(true)
    expect(computerUseTools.claw_desktop_ui_tree).toBe(true)
    expect(computerUseTools.claw_desktop_click_element).toBe(true)

    expect(exploreTools["context7_*"]).toBeUndefined()
    expect(exploreTools["playwright_*"]).toBeUndefined()
  })

  test("omits builtin MCP tool ids when the builtin server is disabled", () => {
    const config = createDefaultConfig()
    config.mcp.builtin.tavily = false

    const researchTools = buildAgentToolConfig(researchAgent, config, config.agents["research-agent"]) ?? {}

    expect(researchTools["tavily_*"]).toBeUndefined()
  })
})
