import { buildAgentToolConfig } from "./mcp-config.js"
import type { AgentDefinition, OpenCodingClawConfig } from "./types.js"

export function toOpenCodeAgentConfig(
  definition: AgentDefinition,
  config: OpenCodingClawConfig,
): Record<string, unknown> {
  const editPermission = definition.permissions["write-repo"] === "allow" ? "allow" : "deny"
  const bashPermission = definition.permissions["run-commands"] === "allow" ? "allow" : "ask"
  const webPermission = definition.permissions["web-research"] === "allow" ? "allow" : "deny"
  const override = config.agents[definition.name]

  return {
    description: definition.description,
    mode: definition.mode,
    model: definition.defaultModel,
    prompt: definition.prompt,
    tools: buildAgentToolConfig(definition, config, override),
    permission: {
      edit: editPermission,
      bash: bashPermission,
      webfetch: webPermission,
    },
  }
}
