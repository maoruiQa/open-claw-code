import type {
  AgentDefinition,
  AgentName,
  ClawMcpServerConfig,
  McpProfileName,
  OpenCodingClawConfig,
} from "./types.js"
import { AST_TOOLKIT } from "../tools/ast/index.js"
import { LSP_TOOLKIT } from "../tools/lsp/index.js"

type OpenCodeMcpServerConfig = {
  type: "local" | "remote"
  enabled?: boolean
  timeout?: number
  command?: string[]
  environment?: Record<string, string>
  url?: string
  headers?: Record<string, string>
}

const CONTEXT7_BASE_TOOLS = [
  "resolve-library-id",
  "get-library-docs",
  "query-docs",
] as const

const PLAYWRIGHT_BASE_TOOLS = [
  "browser_click",
  "browser_close",
  "browser_console_messages",
  "browser_drag",
  "browser_evaluate",
  "browser_file_upload",
  "browser_fill_form",
  "browser_handle_dialog",
  "browser_hover",
  "browser_install",
  "browser_navigate",
  "browser_navigate_back",
  "browser_network_requests",
  "browser_press_key",
  "browser_resize",
  "browser_run_code",
  "browser_select_option",
  "browser_snapshot",
  "browser_tabs",
  "browser_take_screenshot",
  "browser_type",
  "browser_wait_for",
] as const

const TAVILY_BASE_TOOLS = [
  "tavily-search",
  "tavily-extract",
  "tavily-map",
  "tavily-crawl",
  "tavily-research",
] as const

function expandMcpToolAliases(serverName: string, toolNames: readonly string[]): string[] {
  const resolved = new Set<string>()

  for (const toolName of toolNames) {
    const normalized = toolName.replace(/-/g, "_")
    resolved.add(toolName)
    resolved.add(normalized)
    resolved.add(`${serverName}_${toolName}`)
    resolved.add(`${serverName}_${normalized}`)
  }

  return [...resolved]
}

const CONTEXT7_TOOL_IDS = expandMcpToolAliases("context7", CONTEXT7_BASE_TOOLS)
const PLAYWRIGHT_TOOL_IDS = [
  ...expandMcpToolAliases("playwright", PLAYWRIGHT_BASE_TOOLS),
  ...PLAYWRIGHT_BASE_TOOLS,
]
const TAVILY_TOOL_IDS = expandMcpToolAliases("tavily", TAVILY_BASE_TOOLS)
const DESKTOP_TOOL_IDS = [
  "claw_desktop_status",
  "claw_desktop_snapshot",
  "claw_desktop_mouse_move",
  "claw_desktop_click",
  "claw_desktop_drag",
  "claw_desktop_scroll",
  "claw_desktop_type",
  "claw_desktop_press_keys",
  "claw_desktop_launch_app",
  "claw_desktop_open",
  "claw_desktop_windows",
  "claw_desktop_ui_tree",
  "claw_desktop_find_element",
  "claw_desktop_click_element",
  "claw_desktop_type_into_element",
  "claw_desktop_focus_window",
] as const

const MCP_PROFILE_TOOL_IDS: Record<
  McpProfileName,
  (config: OpenCodingClawConfig["mcp"]) => string[]
> = {
  primary: () => [],
  "frontend-execution": (config) => [
    ...(config.builtin.context7 ? CONTEXT7_TOOL_IDS : []),
    ...(config.builtin.playwright ? PLAYWRIGHT_TOOL_IDS : []),
  ],
  "backend-execution": (config) => [
    ...(config.builtin.context7 ? CONTEXT7_TOOL_IDS : []),
  ],
  "research-heavy": (config) => [
    ...(config.builtin.context7 ? CONTEXT7_TOOL_IDS : []),
    ...(config.builtin.tavily ? TAVILY_TOOL_IDS : []),
  ],
  "review-readonly": (config) => [
    ...(config.builtin.context7 ? CONTEXT7_TOOL_IDS : []),
    ...(config.builtin.tavily ? TAVILY_TOOL_IDS : []),
  ],
  "computer-use": (config) => [
    ...(config.builtin.playwright ? PLAYWRIGHT_TOOL_IDS : []),
  ],
  "explore-light": () => [],
}

function toOpenCodeMcpServerConfig(server: ClawMcpServerConfig): OpenCodeMcpServerConfig {
  if (server.type === "local") {
    return {
      type: "local",
      command: server.command ?? [],
      environment: server.environment,
      enabled: server.enabled,
      timeout: server.timeout,
    }
  }

  return {
    type: "remote",
    url: server.url ?? "",
    headers: server.headers,
    enabled: server.enabled,
    timeout: server.timeout,
  }
}

function createBuiltinMcpServers(config: OpenCodingClawConfig["mcp"]): Record<string, OpenCodeMcpServerConfig> {
  const servers: Record<string, OpenCodeMcpServerConfig> = {}

  if (config.builtin.context7) {
    servers.context7 = {
      type: "local",
      command: ["npx", "-y", "@upstash/context7-mcp@latest"],
      enabled: true,
      timeout: 15000,
    }
  }

  if (config.builtin.playwright) {
    servers.playwright = {
      type: "local",
      command: ["npx", "-y", "@playwright/mcp@latest"],
      enabled: true,
      timeout: 15000,
    }
  }

  if (config.builtin.tavily) {
    servers.tavily = {
      type: "local",
      command: ["npx", "-y", "@tavily/mcp-server"],
      environment: process.env.TAVILY_API_KEY
        ? { TAVILY_API_KEY: process.env.TAVILY_API_KEY }
        : undefined,
      enabled: Boolean(process.env.TAVILY_API_KEY),
      timeout: 15000,
    }
  }

  return servers
}

export function buildOpenCodeMcpConfig(config: OpenCodingClawConfig): Record<string, OpenCodeMcpServerConfig> {
  const builtin = createBuiltinMcpServers(config.mcp)
  const overrides = Object.fromEntries(
    Object.entries(config.mcp.servers ?? {}).map(([name, server]) => [name, toOpenCodeMcpServerConfig(server)]),
  )
  return {
    ...builtin,
    ...overrides,
  }
}

export function defaultProfileForAgent(agentName: AgentName): McpProfileName {
  switch (agentName) {
    case "claw-master":
      return "primary"
    case "frontend-agent":
      return "frontend-execution"
    case "backend-agent":
      return "backend-execution"
    case "research-agent":
      return "research-heavy"
    case "review-agent":
      return "review-readonly"
    case "computer-use-agent":
      return "computer-use"
    case "explore-agent":
    default:
      return "explore-light"
  }
}

export function resolveAgentMcpProfile(
  definition: AgentDefinition,
  override: OpenCodingClawConfig["agents"][AgentName] | undefined,
): McpProfileName {
  return override?.mcpProfile ?? defaultProfileForAgent(definition.name)
}

export function resolveMcpProfileToolIds(
  profile: McpProfileName,
  config: OpenCodingClawConfig,
): string[] {
  return [...new Set(MCP_PROFILE_TOOL_IDS[profile](config.mcp))]
}

export function buildAgentToolConfig(
  definition: AgentDefinition,
  config: OpenCodingClawConfig,
  override: OpenCodingClawConfig["agents"][AgentName] | undefined,
): Record<string, boolean> | undefined {
  const tools: Record<string, boolean> = {
    claw_delegate_task: definition.name === "claw-master",
    claw_send_peer_message: true,
    claw_read_peer_inbox: true,
    claw_ack_peer_message: true,
    claw_session_get: true,
    claw_mcp_status: true,
  }

  if (definition.permissions["use-lsp"] === "allow") {
    for (const toolId of LSP_TOOLKIT) {
      tools[toolId] = true
    }
  }

  if (definition.permissions["use-ast"] === "allow") {
    for (const toolId of AST_TOOLKIT) {
      tools[toolId] = true
    }
  }

  if (definition.permissions["desktop-control"] === "allow") {
    for (const toolId of DESKTOP_TOOL_IDS) {
      tools[toolId] = true
    }
  }

  for (const toolId of resolveMcpProfileToolIds(resolveAgentMcpProfile(definition, override), config)) {
    tools[toolId] = true
  }

  if (definition.permissions["send-whatsapp"] === "allow") {
    tools.claw_preview_whatsapp_notification = true
    tools.claw_whatsapp_status = true
    tools.claw_whatsapp_login = true
    tools.claw_whatsapp_receive_on = true
    tools.claw_whatsapp_receive_off = true
    tools.claw_whatsapp_receive_bindings = true
    tools.claw_whatsapp_pairing_start = true
    tools.claw_whatsapp_pairing_pending = true
    tools.claw_whatsapp_pairing_approved = true
    tools.claw_whatsapp_pairing_revoke = true
  }

  return override?.tools ? { ...tools, ...override.tools } : tools
}
