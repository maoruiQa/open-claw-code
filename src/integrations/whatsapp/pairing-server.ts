import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import { AddressInfo } from "node:net"

import type { ResolvedWhatsAppAccount, WhatsAppPairingPending } from "../../shared/types.js"

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function renderPage(
  account: ResolvedWhatsAppAccount,
  pending: WhatsAppPairingPending,
  waLink: string | null,
): string {

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Open Coding Claw Pairing</title>
    <style>
      body { font-family: Georgia, "Times New Roman", serif; background: linear-gradient(135deg, #f6f1e8, #d8e1ef); color: #1b2430; margin: 0; }
      main { max-width: 720px; margin: 48px auto; padding: 32px; background: rgba(255,255,255,0.92); border-radius: 24px; box-shadow: 0 24px 60px rgba(27,36,48,0.18); }
      h1 { margin-top: 0; font-size: 2.2rem; }
      code { display: inline-block; padding: 8px 12px; background: #1b2430; color: #fff; border-radius: 12px; font-size: 1.1rem; letter-spacing: 0.1em; }
      a.button { display: inline-block; padding: 14px 18px; background: #1f5eff; color: white; text-decoration: none; border-radius: 14px; font-weight: 700; }
      p, li { line-height: 1.6; }
    </style>
  </head>
  <body>
    <main>
      <h1>Open Coding Claw Pairing</h1>
      <p>This code links your WhatsApp identity to account <strong>${escapeHtml(account.accountId)}</strong>.</p>
      <p>Your one-time pairing code:</p>
      <p><code>${escapeHtml(pending.code)}</code></p>
      <ol>
        <li>Open the WhatsApp chat that talks to this Open Coding Claw account.</li>
        <li>Send the message <code>PAIR ${escapeHtml(pending.code)}</code>.</li>
        <li>Wait for the approval reply in WhatsApp.</li>
      </ol>
      ${waLink ? `<p><a class="button" href="${waLink}">Open WhatsApp with Prefilled Code</a></p>` : ""}
      <p>This code expires at <strong>${escapeHtml(pending.expiresAt)}</strong>.</p>
    </main>
  </body>
</html>`
}

export class WhatsAppPairingServer {
  private server: Server | null = null
  private origin: string | null = null
  private readonly routeByToken = new Map<
    string,
    { account: ResolvedWhatsAppAccount; pending: WhatsAppPairingPending; waLink: string | null }
  >()

  constructor(
    private readonly host: string,
    private readonly port?: number,
  ) {}

  async ensureStarted(): Promise<string> {
    if (this.server && this.origin) {
      return this.origin
    }

    this.server = createServer((req, res) => {
      this.handleRequest(req, res)
    })

    await new Promise<void>((resolve, reject) => {
      this.server?.once("error", reject)
      this.server?.listen(this.port ?? 0, this.host, () => resolve())
    })

    const address = this.server.address()
    if (!address || typeof address === "string") {
      throw new Error("Failed to resolve WhatsApp pairing server address.")
    }
    const info = address as AddressInfo
    this.origin = `http://${this.host}:${info.port}`
    return this.origin
  }

  async registerPairing(
    account: ResolvedWhatsAppAccount,
    pending: WhatsAppPairingPending,
    waLink: string | null,
  ): Promise<{ url: string }> {
    const origin = await this.ensureStarted()
    this.routeByToken.set(pending.token, { account, pending, waLink })
    return {
      url: `${origin}/pairing?token=${encodeURIComponent(pending.token)}`,
    }
  }

  private handleRequest(req: IncomingMessage, res: ServerResponse): void {
    const base = this.origin ?? `http://${this.host}:${this.port ?? 0}`
    const url = new URL(req.url ?? "/", base)
    if (url.pathname !== "/pairing") {
      res.statusCode = 404
      res.end("not found")
      return
    }

    const token = url.searchParams.get("token") ?? ""
    const pairing = this.routeByToken.get(token)
    if (!pairing) {
      res.statusCode = 404
      res.setHeader("Content-Type", "text/html; charset=utf-8")
      res.end("<h1>Pairing link is invalid or expired.</h1>")
      return
    }

    res.statusCode = 200
    res.setHeader("Content-Type", "text/html; charset=utf-8")
    res.end(renderPage(pairing.account, pairing.pending, pairing.waLink))
  }
}
