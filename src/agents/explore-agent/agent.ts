import { createAgentDefinition } from "../factory.js"
import { EXPLORE_AGENT_PROMPT } from "./prompt.js"

export const exploreAgent = createAgentDefinition({
  name: "explore-agent",
  displayName: "Explore Agent",
  description: "Read-only discovery specialist for grep, LSP, and AST-based exploration.",
  mode: "subagent",
  defaultModel: "openai/gpt-5.4-mini",
  fallbackModels: ["openai/gpt-5.4"],
  prompt: EXPLORE_AGENT_PROMPT,
  taskClasses: ["explore"],
  handoffTargets: [
    "frontend-agent",
    "backend-agent",
    "research-agent",
    "review-agent",
    "claw-master",
  ],
  permissions: {
    "read-repo": "allow",
    "use-lsp": "allow",
    "use-ast": "allow",
    "send-peer-message": "allow",
    "receive-peer-message": "allow",
  },
})
