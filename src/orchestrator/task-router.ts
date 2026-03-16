import type { AgentDefinition, AgentName, TaskClass } from "../shared/types.js"

const DEFAULT_ROUTE_BY_CLASS: Record<TaskClass, AgentName> = {
  frontend: "frontend-agent",
  backend: "backend-agent",
  research: "research-agent",
  review: "review-agent",
  "computer-use": "computer-use-agent",
  explore: "explore-agent",
}

export class TaskRouter {
  constructor(private readonly registry: Map<AgentName, AgentDefinition>) {}

  route(taskClass: TaskClass, preferredAgent?: AgentName): AgentName {
    if (preferredAgent) {
      const preferred = this.registry.get(preferredAgent)
      if (!preferred) {
        throw new Error(`Unknown preferred agent: ${preferredAgent}`)
      }
      if (!preferred.taskClasses.includes(taskClass)) {
        throw new Error(`${preferredAgent} does not handle "${taskClass}" tasks.`)
      }
      return preferredAgent
    }

    const target = DEFAULT_ROUTE_BY_CLASS[taskClass]
    const definition = this.registry.get(target)
    if (!definition) {
      throw new Error(`No agent registered for "${taskClass}" tasks.`)
    }
    return definition.name
  }
}
