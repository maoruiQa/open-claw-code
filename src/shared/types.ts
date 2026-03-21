export const AGENT_NAMES = [
  "claw-master",
  "frontend-agent",
  "backend-agent",
  "research-agent",
  "review-agent",
  "computer-use-agent",
  "explore-agent",
] as const

export type AgentName = (typeof AGENT_NAMES)[number]

export const TASK_CLASSES = [
  "frontend",
  "backend",
  "research",
  "review",
  "computer-use",
  "explore",
] as const

export type TaskClass = (typeof TASK_CLASSES)[number]

export const MESSAGE_TYPES = [
  "request",
  "response",
  "handoff",
  "notify",
  "blocker",
  "artifact",
  "review-request",
] as const

export type MessageType = (typeof MESSAGE_TYPES)[number]

export const TOOL_CAPABILITIES = [
  "read-repo",
  "write-repo",
  "run-commands",
  "use-lsp",
  "use-ast",
  "web-research",
  "review-code",
  "desktop-control",
  "browser-control",
  "send-peer-message",
  "receive-peer-message",
  "send-whatsapp",
] as const

export type ToolCapability = (typeof TOOL_CAPABILITIES)[number]
export type ToolPermissionLevel = "allow" | "ask" | "deny"
export type TaskStatus = "queued" | "running" | "blocked" | "completed"
export type MessageStatus = "pending" | "acknowledged" | "dead-lettered"
export type McpProfileName =
  | "primary"
  | "frontend-execution"
  | "backend-execution"
  | "research-heavy"
  | "review-readonly"
  | "computer-use"
  | "explore-light"

export interface TaskContract {
  goal: string
  scope: string[]
  constraints: string[]
  doneDefinition: string[]
  deliverables: string[]
  verification: string[]
}

export interface TaskEnvelope {
  id: string
  sessionId: string
  taskClass: TaskClass
  assignedAgent: AgentName
  requestedBy: AgentName
  preferredAgent?: AgentName
  status: TaskStatus
  createdAt: string
  updatedAt: string
  runInBackground: boolean
  contract: TaskContract
  parentTaskId?: string
}

export interface PeerMessageEnvelope {
  messageId: string
  threadId: string
  taskId?: string
  correlationId: string
  fromAgent: AgentName
  toAgent: AgentName
  type: MessageType
  priority: "low" | "normal" | "high"
  summary: string
  payload: string
  artifactRefs: string[]
  createdAt: string
  status: MessageStatus
}

export interface SessionRecord {
  id: string
  source: "cli" | "whatsapp" | "tool"
  externalThreadId?: string
  createdAt: string
  updatedAt: string
  taskIds: string[]
}

export interface AgentDefinition {
  name: AgentName
  displayName: string
  description: string
  mode: "primary" | "subagent"
  defaultModel: string
  fallbackModels: string[]
  prompt: string
  taskClasses: TaskClass[]
  handoffTargets: AgentName[]
  permissions: Partial<Record<ToolCapability, ToolPermissionLevel>>
}

export interface AgentOverride {
  enabled?: boolean
  model?: string
  fallbackModels?: string[]
  promptAppend?: string
  handoffTargets?: AgentName[]
  permissions?: Partial<Record<ToolCapability, ToolPermissionLevel>>
  tools?: Record<string, boolean>
  mcpProfile?: McpProfileName
}

export interface OpenCodingClawConfig {
  agents: Partial<Record<AgentName, AgentOverride>>
  routing: {
    maxFanOut: number
    requireReviewForImplementation: boolean
  }
  backgroundTasks: {
    maxSpawnDepth: number
    maxChildrenPerRootSession: number
    retryLimit: number
  }
  messaging: {
    allowPeerToPeer: boolean
    retentionLimit: number
  }
  whatsapp: {
    enabled: boolean
    allowedSenders: string[]
    suppressExecutionTrace: boolean
    authDir: string
    printQrInTerminal: boolean
    defaultTarget?: string
    browserLabel: [string, string, string]
    defaultAccount: string
    accounts?: Record<string, WhatsAppAccountConfig>
    pairing: WhatsAppPairingConfig
  }
  mcp: OpenCodingClawMcpConfig
  computerUse: {
    requireConfirmationForRiskyActions: boolean
    pythonCommand?: string[]
    screenshotDir: string
    defaultSnapshotOcr: boolean
  }
  logging: {
    redactSecrets: boolean
  }
}

export interface NotificationEvent {
  type: "acknowledged" | "blocked" | "completed" | "milestone"
  summary: string
  details?: string
}

export interface WhatsAppAccountConfig {
  enabled?: boolean
  allowedSenders?: string[]
  authDir?: string
  printQrInTerminal?: boolean
  defaultTarget?: string
  browserLabel?: [string, string, string]
}

export interface ResolvedWhatsAppAccount {
  accountId: string
  enabled: boolean
  allowedSenders: string[]
  authDir: string
  printQrInTerminal: boolean
  defaultTarget?: string
  browserLabel: [string, string, string]
}

export interface WhatsAppPairingConfig {
  enabled: boolean
  tokenTtlMinutes: number
  serverHost: string
  serverPort?: number
}

export interface OpenCodingClawMcpConfig {
  enabled: boolean
  builtin: {
    context7: boolean
    tavily: boolean
    playwright: boolean
  }
  servers?: Record<string, ClawMcpServerConfig>
}

export interface ClawMcpServerConfig {
  type: "local" | "remote"
  command?: string[]
  environment?: Record<string, string>
  url?: string
  headers?: Record<string, string>
  oauth?: false | {
    clientId?: string
    clientSecret?: string
    scope?: string
  }
  enabled?: boolean
  timeout?: number
}

export interface WhatsAppOriginMetadata {
  tag: "source:whatsapp"
  channel: "whatsapp"
  accountId: string
  chatId: string
  sender: string
  messageId: string
  pushName?: string
  receivedAt: string
  requiresWhatsappAck: true
}

export interface WhatsAppCommand {
  messageId?: string
  accountId?: string
  sender: string
  chatId: string
  body: string
  sessionId: string
  receivedAt?: string
  pushName?: string
  origin?: WhatsAppOriginMetadata
}

export interface WhatsAppReceiveBinding {
  accountId: string
  sessionId: string
  enabledAt: string
}

export interface WhatsAppInjectedRequest {
  requestId: string
  sessionId: string
  accountId: string
  chatId: string
  originMessageId: string
  receivedAt: string
  userMessageId?: string
  startedAckSent: boolean
  completedAckSent: boolean
  status: "accepted" | "completed" | "failed"
}

export interface WhatsAppPairingPending {
  pairingId: string
  accountId: string
  code: string
  token: string
  createdAt: string
  expiresAt: string
}

export interface WhatsAppPairedUser {
  pairedUserId: string
  accountId: string
  sender: string
  chatId: string
  pushName?: string
  pairedAt: string
}

export interface ComputerUseAction {
  type:
    | "mouse-move"
    | "mouse-click"
    | "mouse-drag"
    | "mouse-scroll"
    | "keyboard-type"
    | "keyboard-press"
    | "keyboard-shortcut"
    | "launch-app"
    | "open-path"
    | "list-windows"
    | "focus-window"
    | "take-screenshot"
    | "ocr-screenshot"
    | "send-external-message"
    | "delete-file"
    | "payment-submit"
    | "credential-fill"
  target?: string
  value?: string
}
