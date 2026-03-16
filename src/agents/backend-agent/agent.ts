import { createAgentDefinition } from "../factory.js"
import { BACKEND_AGENT_PROMPT } from "./prompt.js"

export const backendAgent = createAgentDefinition({
  name: "backend-agent",
  displayName: "Backend Agent",
  description: "Backend specialist for services, APIs, and application logic.",
  mode: "subagent",
  defaultModel: "openai/gpt-5.4",
  fallbackModels: ["anthropic/claude-sonnet-4.6"],
  prompt: BACKEND_AGENT_PROMPT,
  taskClasses: ["backend"],
  handoffTargets: [
    "frontend-agent",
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
    "send-peer-message": "allow",
    "receive-peer-message": "allow",
  },
})
