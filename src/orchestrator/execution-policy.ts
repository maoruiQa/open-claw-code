import type {
  AgentDefinition,
  AgentName,
  MessageType,
  PeerMessageEnvelope,
  ToolCapability,
  ToolPermissionLevel,
} from "../shared/types.js"

export class ExecutionPolicy {
  constructor(private readonly registry: Map<AgentName, AgentDefinition>) {}

  getToolPermission(agentName: AgentName, capability: ToolCapability): ToolPermissionLevel {
    const definition = this.registry.get(agentName)
    if (!definition) {
      throw new Error(`Unknown agent: ${agentName}`)
    }
    return definition.permissions[capability] ?? "deny"
  }

  assertCapability(agentName: AgentName, capability: ToolCapability): void {
    if (this.getToolPermission(agentName, capability) === "deny") {
      throw new Error(`${agentName} cannot use capability "${capability}".`)
    }
  }

  canSendMessage(fromAgent: AgentName, toAgent: AgentName, type: MessageType): boolean {
    const sender = this.registry.get(fromAgent)
    if (!sender) {
      return false
    }

    if (fromAgent === toAgent) {
      return true
    }

    if (!sender.handoffTargets.includes(toAgent)) {
      return false
    }

    if (toAgent === "review-agent") {
      return type === "review-request" || type === "artifact" || type === "request" || type === "notify"
    }

    if (fromAgent === "review-agent") {
      return type === "blocker" || type === "notify" || type === "response"
    }

    return true
  }

  assertPeerMessage(message: Pick<PeerMessageEnvelope, "fromAgent" | "toAgent" | "type">): void {
    if (!this.canSendMessage(message.fromAgent, message.toAgent, message.type)) {
      throw new Error(
        `Peer message denied: ${message.fromAgent} -> ${message.toAgent} (${message.type}).`,
      )
    }
  }
}
