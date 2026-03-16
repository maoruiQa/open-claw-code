import { createAgentDefinition } from "../factory.js"
import { REVIEW_AGENT_PROMPT } from "./prompt.js"

export const reviewAgent = createAgentDefinition({
  name: "review-agent",
  displayName: "Review Agent",
  description: "Review specialist focused on bugs, regressions, and verification.",
  mode: "subagent",
  defaultModel: "openai/gpt-5.4",
  fallbackModels: ["anthropic/claude-sonnet-4.6"],
  prompt: REVIEW_AGENT_PROMPT,
  taskClasses: ["review"],
  handoffTargets: [
    "frontend-agent",
    "backend-agent",
    "claw-master",
  ],
  permissions: {
    "read-repo": "allow",
    "review-code": "allow",
    "use-lsp": "allow",
    "use-ast": "allow",
    "send-peer-message": "allow",
    "receive-peer-message": "allow",
  },
})
