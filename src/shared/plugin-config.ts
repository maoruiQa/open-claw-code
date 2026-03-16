import type { AgentDefinition } from "./types.js"

export function toOpenCodeAgentConfig(definition: AgentDefinition): Record<string, unknown> {
  const editPermission = definition.permissions["write-repo"] === "allow" ? "allow" : "deny"
  const bashPermission = definition.permissions["run-commands"] === "allow" ? "allow" : "ask"
  const webPermission = definition.permissions["web-research"] === "allow" ? "allow" : "deny"

  return {
    description: definition.description,
    mode: definition.mode,
    model: definition.defaultModel,
    prompt: definition.prompt,
    permission: {
      edit: editPermission,
      bash: bashPermission,
      webfetch: webPermission,
    },
  }
}
