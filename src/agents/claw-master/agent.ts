import { createAgentDefinition } from "../factory.js"
import { CLAW_MASTER_PROMPT } from "./prompt.js"

export const clawMasterAgent = createAgentDefinition({
  name: "claw-master",
  displayName: "Open Coding Claw",
  description: "Primary orchestrator that coordinates specialist subagents and never writes code directly.",
  mode: "primary",
  defaultModel: "openai/gpt-5.4",
  fallbackModels: ["anthropic/claude-sonnet-4.6"],
  prompt: CLAW_MASTER_PROMPT,
  taskClasses: ["review"],
  handoffTargets: [
    "frontend-agent",
    "backend-agent",
    "research-agent",
    "review-agent",
    "computer-use-agent",
    "explore-agent",
  ],
  permissions: {
    "read-repo": "allow",
    "write-repo": "deny",
    "run-commands": "ask",
    "use-lsp": "allow",
    "use-ast": "allow",
    "send-peer-message": "allow",
    "receive-peer-message": "allow",
    "send-whatsapp": "allow",
  },
})
