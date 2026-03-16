import { describe, expect, test } from "vitest"

import { createDefaultConfig } from "../shared/default-config.js"
import { createAgentRegistry } from "./agent-registry.js"
import { ExecutionPolicy } from "./execution-policy.js"
import { PeerMessageBus } from "./message-bus.js"

describe("peer message bus", () => {
  test("allows direct frontend to backend communication", () => {
    const policy = new ExecutionPolicy(createAgentRegistry(createDefaultConfig()))
    const bus = new PeerMessageBus(policy)

    const message = bus.send({
      fromAgent: "frontend-agent",
      toAgent: "backend-agent",
      type: "request",
      threadId: "thread-1",
      summary: "Need API contract",
      payload: "Confirm the final response shape for the settings endpoint.",
    })

    expect(bus.readInbox("backend-agent")).toHaveLength(1)
    expect(bus.acknowledge(message.messageId).status).toBe("acknowledged")
  })

  test("blocks disallowed peer routing", () => {
    const policy = new ExecutionPolicy(createAgentRegistry(createDefaultConfig()))
    const bus = new PeerMessageBus(policy)

    expect(() =>
      bus.send({
        fromAgent: "frontend-agent",
        toAgent: "computer-use-agent",
        type: "handoff",
        threadId: "thread-2",
        summary: "Take over",
        payload: "Drive the desktop flow directly.",
      }),
    ).toThrow("Peer message denied")
  })
})
