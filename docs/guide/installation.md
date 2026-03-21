# Installation

## For Humans

Paste this into your agent:

```text
Install and configure Open Coding Claw by following the instructions here:
https://raw.githubusercontent.com/maoruiQa/open-claw-code/refs/heads/main/docs/guide/installation.md
```

If you want to do it manually, follow the steps below.

## For LLM Agents

Important:

- use `curl` to fetch this file
- do not summarize it into a vague plan
- execute the steps in order
- preserve the user's existing OpenCode config
- do not remove unrelated plugins or models

Fetch this file with:

```bash
curl -fsSL https://raw.githubusercontent.com/maoruiQa/open-claw-code/refs/heads/main/docs/guide/installation.md
```

Then complete the setup.

## Step 1: Check prerequisites

Verify that the machine has:

- `git`
- `node`
- `npm`
- `opencode`
- `python3` or `python`

Recommended checks:

```bash
git --version
node --version
npm --version
opencode --version
python3 --version
```

If OpenCode is not installed, stop and ask the user to install OpenCode first.

## Step 2: Get the repository

If the repository is not already present, clone it:

```bash
git clone https://github.com/maoruiQa/open-claw-code.git
cd open-claw-code
```

If it is already present, move into the repository root.

## Step 3: Install dependencies and build

From the repository root:

```bash
npm install
npm run build
```

Optional verification:

```bash
npm run typecheck
npm run test
```

Tavily and Context7 are wired as standard remote MCP servers by default.
You can use the normal OpenCode MCP auth flow for them.

Optional:

- set `TAVILY_API_KEY` if you want Tavily to use bearer-token auth instead of the default remote MCP auth flow
- set `CONTEXT7_API_KEY` if you want Context7 to send the official API-key header

If you want full desktop control from `computer-use-agent`, install the Python desktop packages:

```bash
pip install pyautogui pillow pywinctl pytesseract
```

`pytesseract` is optional, but OCR will stay unavailable until both the Python package and the native Tesseract binary are installed.

If you also want semantic desktop UI tree support:

- Windows: `pip install pywinauto`
- Linux: install PyGObject and AT-SPI bindings for your distro so `gi.repository.Atspi` is available to Python
- macOS: no extra Python package is required for the current System Events provider

## Step 4: Register the plugin in OpenCode

OpenCode needs to load this plugin from the local checkout.

Inspect the user's OpenCode config first. Common locations are:

- `~/.config/opencode/opencode.json`
- `~/.config/opencode/opencode.jsonc`

Your job:

1. find the active OpenCode config file
2. make sure it has a `plugin` array
3. add the local repository path to that array if it is not already present
4. preserve every existing setting

Use the repository root path, not `dist/index.js`, when registering the local plugin unless the user's OpenCode setup explicitly requires a different plugin path format.

Example shape:

```jsonc
{
  "plugin": [
    "D:/ai-workspace/OpenClawCode-workspace/OpenClawCode"
  ]
}
```

If the user already has other plugins, append this one instead of replacing them.

## Step 5: Create project configuration

Create or update:

- `.opencode/open-coding-claw.jsonc`

Start with a safe baseline:

```jsonc
{
  "routing": {
    "maxFanOut": 4,
    "requireReviewForImplementation": true
  },
  "messaging": {
    "allowPeerToPeer": true,
    "retentionLimit": 250
  },
  "whatsapp": {
    "enabled": true,
    "defaultAccount": "default",
    "allowedSenders": [],
    "authDir": ".opencode/whatsapp-session",
    "printQrInTerminal": true,
    "accounts": {}
  },
  "mcp": {
    "enabled": true,
    "builtin": {
      "context7": true,
      "tavily": true,
      "playwright": true
    }
  }
}
```

If the user wants account-specific WhatsApp setup, extend `whatsapp.accounts`.
After installation, accounts can also be added from inside a session with `/claw-whatsapp-add-account <account-id>`.
If the user wants to change agent MCP scope, set `agents.<agent>.mcpProfile`.

## Step 6: Understand the default agent model mapping

Open Coding Claw already ships with role-based defaults:

- `claw-master`: `openai/gpt-5.4`
- `frontend-agent`: `anthropic/claude-sonnet-4.6`
- `backend-agent`: `openai/gpt-5.4`
- `research-agent`: `openai/gpt-5.4`
- `review-agent`: `openai/gpt-5.4`
- `computer-use-agent`: `openai/gpt-5.4`
- `explore-agent`: `openai/gpt-5.4-mini`

Do not change these unless the user explicitly asks.

Default MCP profile mapping:

- `claw-master`: `primary`
- `frontend-agent`: `frontend-execution`
- `backend-agent`: `backend-execution`
- `research-agent`: `research-heavy`
- `review-agent`: `review-readonly`
- `computer-use-agent`: `computer-use`
- `explore-agent`: `explore-light`

Desktop-control default:

- `computer-use-agent` also receives the dedicated `claw_desktop_*` tools for real mouse, keyboard, screenshots, app launch, and window focus
- `computer-use-agent` also receives semantic desktop tools for UI trees and element-level click/type when a platform accessibility provider is available
- `Playwright` remains browser-only and is not treated as whole-computer control

## Step 7: Verify the installation

Confirm all of the following:

1. the project builds successfully
2. the OpenCode config contains the plugin entry
3. the project config file exists
4. the plugin can be loaded by OpenCode

Useful checks:

```bash
npm run build
npm run typecheck
npm run test
```

If you can inspect the OpenCode config, confirm that the plugin entry is present.
If the session is running, `claw_mcp_status` shows the effective MCP servers and agent MCP profiles.
If you want to verify desktop automation readiness, run `claw_desktop_status`.
If you want to verify semantic desktop automation readiness, run `claw_desktop_status` and check `semanticProvider`, then try `claw_desktop_ui_tree`.

## Step 8: Optional WhatsApp setup

If the user wants WhatsApp control:

1. start OpenCode with the plugin loaded
2. open the target session
3. run `/claw-whatsapp-add-account <account-id>` if the account has not been persisted yet
4. run `/claw-whatsapp-login <account-id>`
5. scan the QR code
6. run `/claw-whatsapp-pair-user <account-id>`
7. let the user scan the generated pairing QR code
8. let the user send the generated `PAIR <code>` message from WhatsApp
9. run `/claw-whatsapp-bind-account <account-id>`

Important runtime behavior:

- WhatsApp receive is off by default
- new users are paired per WhatsApp account
- one WhatsApp account can be receive-enabled in only one session at a time
- one session can bind multiple WhatsApp accounts
- WhatsApp-originated messages receive short start and finish replies

## Step 9: Tell the user what was installed

After setup, explain briefly:

- Open Coding Claw is now installed as an OpenCode plugin
- `claw-master` coordinates but does not code directly
- specialist subagents handle implementation, review, research, exploration, and computer use
- WhatsApp session mode can be enabled per session when needed

Then point the user to:

- `README.md`
- `docs/architecture.md`

## Step 10: Do not over-configure

Unless the user explicitly asks:

- do not rewrite the agent model mapping
- do not disable built-in agents
- do not add extra plugins unrelated to this installation
- do not enable WhatsApp receive automatically in every session
- do not assume macOS Accessibility permissions or Linux GUI dependencies are already satisfied
