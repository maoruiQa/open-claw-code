import {
  backendAgent,
  clawMasterAgent,
  computerUseAgent,
  exploreAgent,
  frontendAgent,
  researchAgent,
  reviewAgent,
} from "../agents/index.js"
import type { AgentDefinition, AgentName, OpenCodingClawConfig } from "../shared/types.js"

const BUILTIN_AGENTS: AgentDefinition[] = [
  clawMasterAgent,
  frontendAgent,
  backendAgent,
  researchAgent,
  reviewAgent,
  computerUseAgent,
  exploreAgent,
]

export function createAgentRegistry(config: OpenCodingClawConfig): Map<AgentName, AgentDefinition> {
  const registry = new Map<AgentName, AgentDefinition>()

  for (const definition of BUILTIN_AGENTS) {
    const override = config.agents[definition.name]
    if (override?.enabled === false) {
      continue
    }

    registry.set(definition.name, {
      ...definition,
      defaultModel: override?.model ?? definition.defaultModel,
      fallbackModels: override?.fallbackModels ?? definition.fallbackModels,
      prompt: override?.promptAppend
        ? `${definition.prompt}\n\n${override.promptAppend}`
        : definition.prompt,
      handoffTargets: override?.handoffTargets ?? definition.handoffTargets,
      permissions: {
        ...definition.permissions,
        ...override?.permissions,
      },
    })
  }

  return registry
}
