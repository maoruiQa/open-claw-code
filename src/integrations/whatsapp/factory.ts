import type { OpenCodingClawConfig } from "../../shared/types.js"
import { BaileysWhatsAppWebBridge, type WhatsAppWebBridge } from "./web-bridge.js"

export function createWhatsAppWebBridge(
  config: OpenCodingClawConfig["whatsapp"],
): WhatsAppWebBridge {
  return new BaileysWhatsAppWebBridge(config)
}
