import { copyFileSync, chmodSync, existsSync } from "node:fs"

import {
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  makeWASocket,
  useMultiFileAuthState,
  type ConnectionState,
  type WASocket,
} from "@whiskeysockets/baileys"
import qrcode from "qrcode-terminal"

import {
  ensureWhatsAppAuthDir,
  maybeRestoreCredsFromBackup,
  readCredsJsonRaw,
  resolveWebCredsBackupPath,
  resolveWebCredsPath,
} from "./auth-store.js"

type LoggerLike = {
  level: string
  child: () => LoggerLike
  trace: (...args: unknown[]) => void
  debug: (...args: unknown[]) => void
  info: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
  fatal: (...args: unknown[]) => void
}

function createLogger(): LoggerLike {
  const noop = () => {}
  return {
    level: "silent",
    child: () => createLogger(),
    trace: noop,
    debug: noop,
    info: noop,
    warn: noop,
    error: noop,
    fatal: noop,
  }
}

async function safeSaveCreds(authDir: string, saveCreds: () => Promise<void> | void): Promise<void> {
  const credsPath = resolveWebCredsPath(authDir)
  const backupPath = resolveWebCredsBackupPath(authDir)
  const raw = readCredsJsonRaw(credsPath)
  if (raw) {
    try {
      JSON.parse(raw)
      copyFileSync(credsPath, backupPath)
      if (existsSync(backupPath)) {
        chmodSync(backupPath, 0o600)
      }
    } catch {
      // Preserve the last good backup.
    }
  }

  await Promise.resolve(saveCreds())
  if (existsSync(credsPath)) {
    chmodSync(credsPath, 0o600)
  }
}

export async function createWaSocket(
  printQr: boolean,
  options: {
    authDir: string
    browserLabel: [string, string, string]
    onQr?: (qr: string) => void
  },
): Promise<WASocket> {
  const authDir = ensureWhatsAppAuthDir(options.authDir)
  maybeRestoreCredsFromBackup(authDir)
  const { state, saveCreds } = await useMultiFileAuthState(authDir)
  const { version } = await fetchLatestBaileysVersion()

  const socket = makeWASocket({
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, createLogger()),
    },
    version,
    logger: createLogger(),
    printQRInTerminal: false,
    browser: options.browserLabel,
    syncFullHistory: false,
    markOnlineOnConnect: false,
  })

  socket.ev.on("creds.update", () => {
    void safeSaveCreds(authDir, saveCreds)
  })

  socket.ev.on("connection.update", (update: Partial<ConnectionState>) => {
    const qr = update.qr
    if (!qr) {
      return
    }
    options.onQr?.(qr)
    if (printQr) {
      qrcode.generate(qr, { small: true })
    }
  })

  return socket
}

export async function waitForWaConnection(sock: WASocket): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const handler = (update: Partial<ConnectionState>) => {
      if (update.connection === "open") {
        resolve()
      }
      if (update.connection === "close") {
        reject(update.lastDisconnect ?? new Error("Connection closed"))
      }
    }

    sock.ev.on("connection.update", handler)
  })
}
