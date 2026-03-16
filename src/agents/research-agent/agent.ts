import { createAgentDefinition } from "../factory.js"
import { RESEARCH_AGENT_PROMPT } from "./prompt.js"

export const researchAgent = createAgentDefinition({
  name: "research-agent",
  displayName: "Research Agent",
  description: "Research specialist for web, docs, and external verification.",
  mode: "subagent",
  defaultModel: "openai/gpt-5.4",
  fallbackModels: ["openai/gpt-5-mini"],
  prompt: RESEARCH_AGENT_PROMPT,
  taskClasses: ["research"],
  handoffTargets: [
    "frontend-agent",
    "backend-agent",
    "review-agent",
    "computer-use-agent",
    "explore-agent",
    "claw-master",
  ],
  permissions: {
    "read-repo": "allow",
    "web-research": "allow",
    "send-peer-message": "allow",
    "receive-peer-message": "allow",
  },
})
