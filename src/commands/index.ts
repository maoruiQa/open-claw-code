export interface OpenCodeCommandDefinition {
  name: string
  description?: string
  template: string
  agent?: string
  model?: string
  subtask?: boolean
  argumentHint?: string
}

function wrapCommand(template: string, withArguments = true): string {
  return withArguments
    ? `<command-instruction>
${template}
</command-instruction>

<user-request>
$ARGUMENTS
</user-request>`
    : `<command-instruction>
${template}
</command-instruction>`
}

export function createOpenCodingClawCommands(): Record<string, OpenCodeCommandDefinition> {
  return {
    "claw-whatsapp-accounts": {
      name: "claw-whatsapp-accounts",
      description: "Show configured WhatsApp accounts, login state, pairing state, and active receive bindings.",
      template: wrapCommand(`Inspect WhatsApp account state for Open Coding Claw.

Run \`claw_whatsapp_status\`.

Return a concise operator-facing summary with:
- configured/default account
- known accounts and whether each one is linked
- active receive bindings by session
- pending pairing requests
- approved paired users

If there are no extra accounts yet, say so explicitly.`, false),
    },
    "claw-whatsapp-add-account": {
      name: "claw-whatsapp-add-account",
      description: "Persist a new WhatsApp account id, then start the login flow for it.",
      argumentHint: "<account-id>",
      template: wrapCommand(`Create a new persisted WhatsApp account for Open Coding Claw.

Rules:
- Require a non-empty account id from the user request.
- If the account id is missing, stop and ask for one short account id such as \`ops\` or \`personal\`.
- Do not invent the account id.

Execution:
1. Use \`claw_whatsapp_account_add\` with the requested \`account_id\`.
2. Then use \`claw_whatsapp_login\` for the same account id.
3. Report the account id, config path, and whether a login QR is ready.
4. If a QR string is returned, include it in the response.

Do not bind receive mode automatically. That is a separate step.`),
    },
    "claw-whatsapp-login": {
      name: "claw-whatsapp-login",
      description: "Start or resume the WhatsApp Web QR login flow for one account.",
      argumentHint: "<account-id>",
      template: wrapCommand(`Start or resume WhatsApp Web login for one account.

Rules:
- Require an account id from the user request.
- If missing, ask for the account id.

Execution:
1. Use \`claw_whatsapp_login\` with the requested \`account_id\`.
2. Return the login status clearly.
3. If the tool returns a QR string, print it for the user.

Do not enable receive mode in this command.`),
    },
    "claw-whatsapp-pair-user": {
      name: "claw-whatsapp-pair-user",
      description: "Generate a QR-based user pairing request for a WhatsApp account.",
      argumentHint: "<account-id>",
      template: wrapCommand(`Generate a QR-based user pairing request.

Rules:
- Require an account id from the user request.
- If missing, ask for the account id.

Execution:
1. Use \`claw_whatsapp_pairing_start\` with the requested \`account_id\`.
2. Return the account id, expiry time, pairing URL, optional WhatsApp deep link, and QR text.
3. Explain in one short paragraph that the user must scan the QR or open the link, then send the generated \`PAIR <code>\` message from WhatsApp.`),
    },
    "claw-whatsapp-bind-account": {
      name: "claw-whatsapp-bind-account",
      description: "Enable WhatsApp receive mode for the current session using one configured account.",
      argumentHint: "<account-id>",
      template: wrapCommand(`Bind one existing WhatsApp account to the current session for inbound receive mode.

Rules:
- Require an account id from the user request.
- If missing, ask for the account id.

Execution:
1. Optionally inspect \`claw_whatsapp_status\` first if needed for validation.
2. Use \`claw_whatsapp_receive_on\` with the requested \`account_id\`.
3. Report the bound account id and current login state.

If the account is already bound to another session, report that conflict plainly and do not hide the session id returned by the tool.`),
    },
    "claw-whatsapp-unbind-account": {
      name: "claw-whatsapp-unbind-account",
      description: "Disable WhatsApp receive mode for the current session.",
      argumentHint: "[account-id]",
      template: wrapCommand(`Disable WhatsApp receive mode for the current session.

Execution:
1. If the user supplied an account id, use \`claw_whatsapp_receive_off\` with that \`account_id\`.
2. Otherwise use \`claw_whatsapp_receive_off\` with no arguments to remove all current-session bindings.
3. Return what was removed.`),
    },
  }
}
