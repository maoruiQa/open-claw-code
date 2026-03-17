import { createAgentDefinition } from "../factory.js"
import { COMPUTER_USE_AGENT_PROMPT } from "./prompt.js"

export const computerUseAgent = createAgentDefinition({
  name: "computer-use-agent",
  displayName: "Computer Use Agent",
  description: "Desktop-control specialist for browser and full-computer workflows across Windows, macOS, and Linux.",
  mode: "subagent",
  defaultModel: "openai/gpt-5.4",
  fallbackModels: ["anthropic/claude-sonnet-4.6"],
  prompt: COMPUTER_USE_AGENT_PROMPT,
  taskClasses: ["computer-use"],
  handoffTargets: [
    "frontend-agent",
    "backend-agent",
    "research-agent",
    "review-agent",
    "claw-master",
  ],
  permissions: {
    "read-repo": "allow",
    "desktop-control": "allow",
    "browser-control": "allow",
    "send-peer-message": "allow",
    "receive-peer-message": "allow",
  },
})
