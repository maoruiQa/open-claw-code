import { describe, expect, test } from "vitest"

import { createDefaultConfig } from "../src/shared/default-config.js"
import { createAgentRegistry } from "../src/orchestrator/agent-registry.js"
import { ClawCoordinator } from "../src/orchestrator/coordinator.js"
import { ExecutionPolicy } from "../src/orchestrator/execution-policy.js"
import { PeerMessageBus } from "../src/orchestrator/message-bus.js"
import { SessionStore } from "../src/orchestrator/session-store.js"
import { TaskRouter } from "../src/orchestrator/task-router.js"
import {
  InMemoryWhatsAppWebBridge,
  WhatsAppCommandIngress,
  WhatsAppCommandInbox,
  WhatsAppNotifier,
  WhatsAppPolicy,
  WhatsAppStateStore,
} from "../src/integrations/whatsapp/index.js"

function createSystem() {
  const config = createDefaultConfig()
  config.whatsapp.allowedSenders = ["self@c.us"]

  const registry = createAgentRegistry(config)
  const policy = new ExecutionPolicy(registry)
  const router = new TaskRouter(registry)
  const sessionStore = new SessionStore()
  const bus = new PeerMessageBus(policy)
  const bridge = new InMemoryWhatsAppWebBridge()
  const inbox = new WhatsAppCommandInbox()
  const whatsappPolicy = new WhatsAppPolicy(config.whatsapp)
  const notifier = new WhatsAppNotifier(bridge, whatsappPolicy)
  const coordinator = new ClawCoordinator(router, policy, sessionStore, bus, notifier)
  const ingress = new WhatsAppCommandIngress(
    whatsappPolicy,
    sessionStore,
    new WhatsAppStateStore(),
  )
  bridge.setInboundHandler((message) => {
    inbox.enqueue(ingress.acceptInboundMessage(message))
  })

  return { sessionStore, bus, coordinator, ingress, bridge, inbox }
}

describe("orchestration integration", () => {
  test("routes explore work and lets subagents talk directly", () => {
    const { sessionStore, bus, coordinator } = createSystem()
    const session = sessionStore.openSession("cli")

    const exploreTask = coordinator.delegateTask({
      sessionId: session.id,
      taskClass: "explore",
      requestedBy: "claw-master",
      contract: {
        goal: "Map the relevant React entrypoints.",
        scope: ["Find the settings dashboard components."],
        constraints: [],
        doneDefinition: ["Produce a concise location summary."],
        deliverables: ["File list"],
        verification: ["Cross-check symbols with LSP."],
      },
    })

    expect(exploreTask.assignedAgent).toBe("explore-agent")

    coordinator.sendPeerMessage({
      fromAgent: "frontend-agent",
      toAgent: "backend-agent",
      type: "request",
      threadId: "api-contract",
      summary: "Need payload shape",
      payload: "Confirm the settings form response contract.",
    })

    expect(bus.readInbox("backend-agent")).toHaveLength(1)
  })

  test("creates review follow-up and whatsapp-safe status", async () => {
    const { sessionStore, coordinator, ingress, bridge } = createSystem()
    const command = ingress.acceptMessage("self@c.us", "self-chat", "Check the feature branch.")

    const buildTask = coordinator.delegateTask({
      sessionId: command.sessionId,
      taskClass: "backend",
      requestedBy: "claw-master",
      contract: {
        goal: "Update the API contract.",
        scope: ["Adjust the settings save endpoint."],
        constraints: ["Keep existing auth behavior unchanged."],
        doneDefinition: ["Endpoint contract updated."],
        deliverables: ["Updated handler", "Tests"],
        verification: ["Run backend tests."],
      },
    })

    const reviewTask = coordinator.requestReview(
      buildTask.id,
      command.sessionId,
      "backend-agent",
      "Review the API contract change.",
    )

    expect(reviewTask.assignedAgent).toBe("review-agent")

    await coordinator.sendNotification({
      chatId: "self-chat",
      event: {
        type: "completed",
        summary: "The work is finished. You can review it when you are back.",
      },
    })

    expect(sessionStore.getSession(command.sessionId)).toBeDefined()
    expect(bridge.sentMessages[0]?.text).toContain("The work is finished")
  })

  test("converts inbound whatsapp messages into pending inbox commands", async () => {
    const { bridge, inbox } = createSystem()

    await bridge.emitInbound({
      accountId: "default",
      messageId: "wa-msg-1",
      sender: "self@c.us",
      chatId: "self-chat",
      body: "build the feature",
      receivedAt: new Date().toISOString(),
      pushName: "Self",
    })

    expect(inbox.listPending()).toHaveLength(1)
    expect(inbox.listPending()[0]?.body).toBe("build the feature")
  })
})
