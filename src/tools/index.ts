import { tool, type ToolDefinition } from "@opencode-ai/plugin/tool"

import { AST_TOOLKIT } from "./ast/index.js"
import { createComputerUseTools, DesktopController } from "./computer-use/index.js"
import { LSP_TOOLKIT } from "./lsp/index.js"
import type { AgentDefinition, OpenCodingClawConfig } from "../shared/types.js"
import {
  buildOpenCodeMcpConfig,
  resolveAgentMcpProfile,
  resolveMcpProfileToolIds,
} from "../shared/mcp-config.js"
import type { WhatsAppWebBridge } from "../integrations/whatsapp/index.js"
import { WhatsAppAccountManager } from "../integrations/whatsapp/account-manager.js"
import { WhatsAppPairingService } from "../integrations/whatsapp/pairing-service.js"
import { WhatsAppReceiveBindings } from "../integrations/whatsapp/receive-bindings.js"
import { ClawCoordinator } from "../orchestrator/coordinator.js"
import { PeerMessageBus } from "../orchestrator/message-bus.js"
import { SessionStore } from "../orchestrator/session-store.js"
import type { AgentName, TaskClass } from "../shared/types.js"

export function createTools(args: {
  projectDir: string
  clawConfig: OpenCodingClawConfig
  agentRegistry: Map<AgentName, AgentDefinition>
  coordinator: ClawCoordinator
  messageBus: PeerMessageBus
  sessionStore: SessionStore
  whatsappBridge: WhatsAppWebBridge
  whatsappBindings: WhatsAppReceiveBindings
  whatsappPairing: WhatsAppPairingService
  }): Record<string, ToolDefinition> {
  const whatsappAccountManager = new WhatsAppAccountManager(args.projectDir, args.clawConfig)

  const claw_delegate_task = tool({
    description: "Create a typed delegated task for an Open Coding Claw subagent.",
    args: {
      session_id: tool.schema.string().optional().describe("Session identifier. Defaults to the current session."),
      requested_by: tool.schema.string().describe("Requesting agent name."),
      task_class: tool.schema.string().describe("Task class."),
      goal: tool.schema.string().describe("Single-sentence task goal."),
      run_in_background: tool.schema.boolean().optional().describe("Run asynchronously."),
      preferred_agent: tool.schema.string().optional().describe("Optional target agent override."),
    },
    execute: async (input, context) => {
      const sessionId = input.session_id ?? context.sessionID
      args.sessionStore.ensureSession(sessionId, sessionId === context.sessionID ? "cli" : "tool")
      const task = args.coordinator.delegateTask({
        sessionId,
        requestedBy: input.requested_by as AgentName,
        taskClass: input.task_class as TaskClass,
        preferredAgent: input.preferred_agent as AgentName | undefined,
        runInBackground: input.run_in_background,
        contract: {
          goal: input.goal,
          scope: [],
          constraints: [],
          doneDefinition: [],
          deliverables: [],
          verification: [],
        },
      })
      return JSON.stringify(task, null, 2)
    },
  })

  const desktopTools = createComputerUseTools({
    controller: new DesktopController(args.projectDir, args.clawConfig.computerUse),
    config: args.clawConfig.computerUse,
  })

  const claw_send_peer_message = tool({
    description: "Send a typed peer message between two subagents without routing through the master agent.",
    args: {
      from_agent: tool.schema.string().describe("Sender agent."),
      to_agent: tool.schema.string().describe("Recipient agent."),
      thread_id: tool.schema.string().describe("Conversation thread id."),
      type: tool.schema.string().describe("Message type."),
      summary: tool.schema.string().describe("Short summary."),
      payload: tool.schema.string().describe("Full payload."),
    },
    execute: async (input) => {
      const message = args.coordinator.sendPeerMessage({
        fromAgent: input.from_agent as AgentName,
        toAgent: input.to_agent as AgentName,
        type: input.type as never,
        threadId: input.thread_id,
        summary: input.summary,
        payload: input.payload,
      })
      return JSON.stringify(message, null, 2)
    },
  })

  const claw_read_peer_inbox = tool({
    description: "Read pending peer messages for an agent inbox.",
    args: {
      agent: tool.schema.string().describe("Agent name."),
    },
    execute: async (input) => {
      return JSON.stringify(args.messageBus.readInbox(input.agent as AgentName), null, 2)
    },
  })

  const claw_ack_peer_message = tool({
    description: "Acknowledge a peer message by id.",
    args: {
      message_id: tool.schema.string().describe("Message id."),
    },
    execute: async (input) => {
      return JSON.stringify(args.messageBus.acknowledge(input.message_id), null, 2)
    },
  })

  const claw_session_get = tool({
    description: "Inspect an Open Coding Claw session and its tasks.",
    args: {
      session_id: tool.schema.string().optional().describe("Session id. Defaults to the current session."),
    },
    execute: async (input, context) => {
      const sessionId = input.session_id ?? context.sessionID
      const session = args.sessionStore.getSession(sessionId)
      const tasks = args.sessionStore.listSessionTasks(sessionId)
      return JSON.stringify({
        session,
        tasks,
        lspToolkit: [...LSP_TOOLKIT],
        astToolkit: [...AST_TOOLKIT],
      }, null, 2)
    },
  })

  const claw_preview_whatsapp_notification = tool({
    description: "Preview a short WhatsApp-safe status message.",
    args: {
      type: tool.schema.string().describe("Notification type."),
      summary: tool.schema.string().describe("Summary text."),
    },
    execute: async (input) => {
      return args.coordinator.previewNotification({
        type: input.type as never,
        summary: input.summary,
      })
    },
  })

  const claw_mcp_status = tool({
    description: "Inspect built-in MCP server wiring and the effective MCP tool profile for each agent.",
    args: {},
    execute: async () => {
      return JSON.stringify({
        enabled: args.clawConfig.mcp.enabled,
        builtin: args.clawConfig.mcp.builtin,
        servers: buildOpenCodeMcpConfig(args.clawConfig),
        agents: Object.fromEntries(
          [...args.agentRegistry.values()].map((definition) => {
            const override = args.clawConfig.agents[definition.name]
            const profile = resolveAgentMcpProfile(definition, override)
            return [
              definition.name,
              {
                profile,
                toolIds: resolveMcpProfileToolIds(profile, args.clawConfig),
              },
            ]
          }),
        ),
      }, null, 2)
    },
  })

  const claw_whatsapp_status = tool({
    description: "Return WhatsApp account login states and active session receive bindings.",
    args: {},
    execute: async () => {
      return JSON.stringify({
        defaultAccountId: args.whatsappBridge.resolveDefaultAccountId(),
        accounts: await args.whatsappBridge.listLoginStates(),
        bindings: args.whatsappBindings.listBindings(),
        pendingPairings: args.whatsappPairing.listPending(),
        approvedUsers: args.whatsappPairing.listApproved(),
      }, null, 2)
    },
  })

  const claw_whatsapp_login = tool({
    description: "Start or resume a WhatsApp Web QR login flow for a configured account.",
    args: {
      account_id: tool.schema.string().optional().describe("Optional WhatsApp account id."),
    },
    execute: async (input) => {
      return JSON.stringify(await args.whatsappBridge.startLogin(input.account_id), null, 2)
    },
  })

  const claw_whatsapp_account_add = tool({
    description: "Persist a WhatsApp account in project config so it can be listed and reused across sessions.",
    args: {
      account_id: tool.schema.string().describe("WhatsApp account id to create or update."),
      enabled: tool.schema.boolean().optional().describe("Whether this account is enabled."),
      allowed_senders: tool.schema.array(tool.schema.string()).optional().describe("Optional allowed sender list."),
      auth_dir: tool.schema.string().optional().describe("Optional auth directory override."),
      default_target: tool.schema.string().optional().describe("Optional default WhatsApp target."),
      print_qr_in_terminal: tool.schema.boolean().optional().describe("Whether to print login QR in terminal."),
      set_as_default: tool.schema.boolean().optional().describe("Set this account as the default account."),
    },
    execute: async (input) => {
      return JSON.stringify(
        whatsappAccountManager.upsertAccount({
          accountId: input.account_id,
          enabled: input.enabled,
          allowedSenders: input.allowed_senders,
          authDir: input.auth_dir,
          defaultTarget: input.default_target,
          printQrInTerminal: input.print_qr_in_terminal,
          setAsDefault: input.set_as_default,
        }),
        null,
        2,
      )
    },
  })

  const claw_whatsapp_receive_on = tool({
    description: "Enable WhatsApp receive for the current session using one configured account.",
    args: {
      account_id: tool.schema.string().optional().describe("Optional WhatsApp account id."),
    },
    execute: async (input, context) => {
      const accountId = input.account_id ?? args.whatsappBridge.resolveDefaultAccountId()
      args.sessionStore.ensureSession(context.sessionID, "cli")
      const binding = args.whatsappBindings.bind(context.sessionID, accountId)
      return JSON.stringify({
        binding,
        loginState: await args.whatsappBridge.getLoginState(accountId),
      }, null, 2)
    },
  })

  const claw_whatsapp_receive_off = tool({
    description: "Disable WhatsApp receive bindings for the current session.",
    args: {
      account_id: tool.schema.string().optional().describe("Optional WhatsApp account id to unbind."),
    },
    execute: async (input, context) => {
      return JSON.stringify({
        removed: args.whatsappBindings.unbind({
          sessionId: context.sessionID,
          accountId: input.account_id,
        }),
      }, null, 2)
    },
  })

  const claw_whatsapp_receive_bindings = tool({
    description: "List active runtime WhatsApp receive bindings across sessions.",
    args: {},
    execute: async () => {
      return JSON.stringify(args.whatsappBindings.listBindings(), null, 2)
    },
  })

  const claw_whatsapp_pairing_start = tool({
    description: "Create a new QR-based pairing request for a WhatsApp account.",
    args: {
      account_id: tool.schema.string().optional().describe("Optional WhatsApp account id."),
    },
    execute: async (input) => {
      return JSON.stringify(await args.whatsappPairing.startPairing(input.account_id), null, 2)
    },
  })

  const claw_whatsapp_pairing_pending = tool({
    description: "List pending QR/user pairing requests.",
    args: {
      account_id: tool.schema.string().optional().describe("Optional WhatsApp account id."),
    },
    execute: async (input) => {
      return JSON.stringify(args.whatsappPairing.listPending(input.account_id), null, 2)
    },
  })

  const claw_whatsapp_pairing_approved = tool({
    description: "List approved WhatsApp users that are paired to accounts.",
    args: {
      account_id: tool.schema.string().optional().describe("Optional WhatsApp account id."),
    },
    execute: async (input) => {
      return JSON.stringify(args.whatsappPairing.listApproved(input.account_id), null, 2)
    },
  })

  const claw_whatsapp_pairing_revoke = tool({
    description: "Revoke an approved WhatsApp user from one account.",
    args: {
      account_id: tool.schema.string().describe("WhatsApp account id."),
      sender: tool.schema.string().describe("Authorized sender id to revoke."),
    },
    execute: async (input) => {
      return JSON.stringify(args.whatsappPairing.revoke(input.account_id, input.sender), null, 2)
    },
  })

  return {
    ...desktopTools,
    claw_delegate_task,
    claw_send_peer_message,
    claw_read_peer_inbox,
    claw_ack_peer_message,
    claw_session_get,
    claw_mcp_status,
    claw_preview_whatsapp_notification,
    claw_whatsapp_status,
    claw_whatsapp_account_add,
    claw_whatsapp_login,
    claw_whatsapp_receive_on,
    claw_whatsapp_receive_off,
    claw_whatsapp_receive_bindings,
    claw_whatsapp_pairing_start,
    claw_whatsapp_pairing_pending,
    claw_whatsapp_pairing_approved,
    claw_whatsapp_pairing_revoke,
  }
}
