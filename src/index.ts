import type { Plugin } from "@opencode-ai/plugin"

import { createAgentRegistry } from "./orchestrator/agent-registry.js"
import { ClawCoordinator } from "./orchestrator/coordinator.js"
import { ExecutionPolicy } from "./orchestrator/execution-policy.js"
import { PeerMessageBus } from "./orchestrator/message-bus.js"
import { SessionStore } from "./orchestrator/session-store.js"
import { TaskRouter } from "./orchestrator/task-router.js"
import {
  WhatsAppInjectedRequestStore,
  WhatsAppNotifier,
  WhatsAppPairingServer,
  WhatsAppPairingService,
  WhatsAppPolicy,
  WhatsAppReceiveBindings,
  WhatsAppSessionInjector,
  createWhatsAppWebBridge,
  extractWhatsAppOriginMetadata,
} from "./integrations/whatsapp/index.js"
import { createOpenCodingClawCommands } from "./commands/index.js"
import { loadOpenCodingClawConfig } from "./shared/config.js"
import { buildOpenCodeMcpConfig } from "./shared/mcp-config.js"
import { toOpenCodeAgentConfig } from "./shared/plugin-config.js"
import { createTools } from "./tools/index.js"

const OpenCodingClawPlugin: Plugin = async (ctx) => {
  const clawConfig = loadOpenCodingClawConfig(ctx.directory)
  const registry = createAgentRegistry(clawConfig)
  const policy = new ExecutionPolicy(registry)
  const router = new TaskRouter(registry)
  const sessionStore = new SessionStore()
  const messageBus = new PeerMessageBus(policy)
  const whatsappBridge = createWhatsAppWebBridge(clawConfig.whatsapp)
  const whatsappPairingServer = new WhatsAppPairingServer(
    clawConfig.whatsapp.pairing.serverHost,
    clawConfig.whatsapp.pairing.serverPort,
  )
  const whatsappPairing = new WhatsAppPairingService(
    clawConfig.whatsapp,
    whatsappBridge,
    whatsappPairingServer,
  )
  const whatsappPolicy = new WhatsAppPolicy(
    clawConfig.whatsapp,
    (accountId) => whatsappPairing.listApprovedSenders(accountId),
  )
  const whatsappBindings = new WhatsAppReceiveBindings()
  const whatsappRequests = new WhatsAppInjectedRequestStore()
  const notifier = new WhatsAppNotifier(whatsappBridge, whatsappPolicy)
  const whatsappInjector = new WhatsAppSessionInjector(
    ctx.client,
    whatsappPolicy,
    notifier,
    whatsappPairing,
    whatsappBindings,
    whatsappRequests,
  )
  const coordinator = new ClawCoordinator(router, policy, sessionStore, messageBus, notifier)

  whatsappBridge.setInboundHandler(async (message) => {
    if (!clawConfig.whatsapp.enabled) {
      return
    }
    try {
      await whatsappInjector.handleInboundMessage(message)
    } catch (error) {
      console.error("Failed to inject WhatsApp message into session:", error)
    }
  })

  if (clawConfig.whatsapp.enabled) {
    await whatsappBridge.connectAllLinked()
  }

  return {
    tool: createTools({
      projectDir: ctx.directory,
      clawConfig,
      agentRegistry: registry,
      coordinator,
      messageBus,
      sessionStore,
      whatsappBridge,
      whatsappBindings,
      whatsappPairing,
    }),
    event: async ({ event }) => {
      switch (event.type) {
        case "message.updated": {
          const message = event.properties.info
          if (message.role !== "assistant" || !message.time.completed) {
            return
          }
          await whatsappInjector.notifyCompletedByUserMessageId(message.parentID)
          return
        }
        case "session.idle":
          await whatsappInjector.notifyCompletedForSessionIdle(event.properties.sessionID)
          return
        case "session.deleted":
          whatsappInjector.clearSession(event.properties.info.id)
          sessionStore.deleteSession(event.properties.info.id)
          return
        default:
          return
      }
    },
    "chat.message": async (input, output) => {
      const origin = extractWhatsAppOriginMetadata(output.parts)
      sessionStore.ensureSession(
        input.sessionID,
        origin ? "whatsapp" : "cli",
        origin ? `${origin.accountId}:${origin.chatId}` : undefined,
      )
    },
    config: async (config: Record<string, unknown>) => {
      const existingAgents = (config.agent as Record<string, unknown> | undefined) ?? {}
      const existingCommands = (config.command as Record<string, unknown> | undefined) ?? {}
      const nextAgents: Record<string, unknown> = { ...existingAgents }

      for (const definition of registry.values()) {
        nextAgents[definition.name] = toOpenCodeAgentConfig(definition, clawConfig)
      }

      if (clawConfig.mcp.enabled) {
        config.mcp = {
          ...((config.mcp as Record<string, unknown> | undefined) ?? {}),
          ...buildOpenCodeMcpConfig(clawConfig),
        }
      }

      config.agent = nextAgents
      config.command = {
        ...existingCommands,
        ...createOpenCodingClawCommands(),
      }
      config.default_agent = "claw-master"
    },
  }
}

export default OpenCodingClawPlugin

export type {
  AgentDefinition,
  AgentName,
  NotificationEvent,
  OpenCodingClawConfig,
  PeerMessageEnvelope,
  TaskClass,
  TaskContract,
  TaskEnvelope,
  WhatsAppCommand,
} from "./shared/types.js"
