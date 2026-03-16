import { createAgentDefinition } from "../factory.js"
import { FRONTEND_AGENT_PROMPT } from "./prompt.js"

export const frontendAgent = createAgentDefinition({
  name: "frontend-agent",
  displayName: "Frontend Agent",
  description: "Frontend specialist for UI, UX, and client-side implementation.",
  mode: "subagent",
  defaultModel: "anthropic/claude-sonnet-4.6",
  fallbackModels: ["openai/gpt-5.4"],
  prompt: FRONTEND_AGENT_PROMPT,
  taskClasses: ["frontend"],
  handoffTargets: [
    "backend-agent",
    "research-agent",
    "review-agent",
    "explore-agent",
    "claw-master",
  ],
  permissions: {
    "read-repo": "allow",
    "write-repo": "allow",
    "run-commands": "allow",
    "use-lsp": "allow",
    "use-ast": "allow",
    "browser-control": "allow",
    "send-peer-message": "allow",
    "receive-peer-message": "allow",
  },
})
