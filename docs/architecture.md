# Open Coding Claw Architecture

Open Coding Claw is an OpenCode plugin-first orchestration layer for hierarchical multi-agent work.

## Layers

1. `claw-master`
   Primary orchestrator. Reads context, decomposes work, delegates tasks, aggregates results, and emits user-facing status updates.
2. Specialist subagents
   `frontend-agent`, `backend-agent`, `research-agent`, `review-agent`, `computer-use-agent`, and `explore-agent`.
3. Shared infrastructure
   Task routing, execution policy, peer messaging, session state, WhatsApp pairing/notification policy, MCP baseline, desktop-control runtime, and computer-use safety policy.

## Core rules

- `claw-master` never writes code directly.
- Implementation work is delegated to specialist agents.
- Peer-to-peer subagent messaging is allowed through a typed internal bus.
- MCP servers for docs, research, and browser automation are enabled by default.
- MCP tool visibility is shaped by agent role and can be overridden per agent with `mcpProfile`.
- Whole-computer desktop control is implemented separately from browser MCPs and is currently backed by a local Python driver.
- The desktop layer now has two modes: physical input/screenshot control and optional semantic accessibility-tree control.
- WhatsApp responses are concise and do not expose internal execution steps.
- Computer-use actions require approval gates for risky operations.

## Included in v0.1.0

- typed config loading from `.opencode/open-coding-claw.jsonc`
- built-in agent registry with default model assignments
- task router and session store
- peer message bus with ACL enforcement
- WhatsApp ingress/notifier primitives and notification redaction
- QR-based WhatsApp pairing for per-account user approval
- Baileys-based WhatsApp Web bridge with persisted multi-file auth state, QR login, and reconnect-on-start when credentials already exist
- built-in MCP baseline for Context7, Tavily, and Playwright
- role-scoped MCP profiles with practical defaults for frontend, backend, research, review, computer-use, and explore
- cross-platform desktop-control tools for mouse, keyboard, screenshots, window focus, app launch, and path opening
- optional semantic desktop providers for UI tree inspection and element-level actions
- computer-use safety policy
- OpenCode plugin entrypoint and tool surface

## WhatsApp implementation note

The WhatsApp bridge intentionally follows the same general approach used by `openclaw`:

- `Baileys` for WhatsApp Web connectivity
- multi-file auth state persisted under the configured `authDir`
- backup-aware credential restore for `creds.json`
- QR-based login flow
- active listener registration for outbound sends after restart

Open Coding Claw keeps this as a smaller integration surface than `openclaw`: single configured bridge, focused on command ingress and concise status delivery for the master agent.
