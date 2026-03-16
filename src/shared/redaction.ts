const SECRET_PATTERNS = [
  /\bsk-[a-zA-Z0-9]{12,}\b/g,
  /\bAIza[0-9A-Za-z\-_]{20,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bBearer\s+[A-Za-z0-9\-_.=+/]{16,}\b/gi,
]

export function redactSecrets(input: string): string {
  let output = input
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, "[redacted]")
  }
  return output
}
