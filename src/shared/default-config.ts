import type { OpenCodingClawConfig } from "./types.js"

export function createDefaultConfig(): OpenCodingClawConfig {
  return {
    agents: {
      "claw-master": { model: "openai/gpt-5.4" },
      "frontend-agent": { model: "anthropic/claude-sonnet-4.6" },
      "backend-agent": { model: "openai/gpt-5.4" },
      "research-agent": { model: "openai/gpt-5.4" },
      "review-agent": { model: "openai/gpt-5.4" },
      "computer-use-agent": { model: "openai/gpt-5.4" },
      "explore-agent": { model: "openai/gpt-5.4-mini" },
    },
    routing: {
      maxFanOut: 4,
      requireReviewForImplementation: true,
    },
    backgroundTasks: {
      maxSpawnDepth: 4,
      maxChildrenPerRootSession: 24,
      retryLimit: 2,
    },
    messaging: {
      allowPeerToPeer: true,
      retentionLimit: 250,
    },
    whatsapp: {
      enabled: true,
      allowedSenders: [],
      suppressExecutionTrace: true,
      authDir: ".opencode/whatsapp-session",
      printQrInTerminal: true,
      defaultTarget: undefined,
      browserLabel: ["Open Coding Claw", "plugin", "0.1.0"],
      defaultAccount: "default",
      accounts: {},
      pairing: {
        enabled: true,
        tokenTtlMinutes: 15,
        serverHost: "127.0.0.1",
        serverPort: undefined,
      },
    },
    mcp: {
      enabled: true,
      builtin: {
        context7: true,
        tavily: true,
        playwright: true,
      },
      servers: {},
    },
    computerUse: {
      requireConfirmationForRiskyActions: true,
      pythonCommand: undefined,
      screenshotDir: ".opencode/computer-use/screenshots",
      defaultSnapshotOcr: false,
    },
    logging: {
      redactSecrets: true,
    },
  }
}
