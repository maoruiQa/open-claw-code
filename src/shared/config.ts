import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parse } from "jsonc-parser"

import { createDefaultConfig } from "./default-config.js"
import type { OpenCodingClawConfig } from "./types.js"

const CONFIG_FILES = [
  ".opencode/open-coding-claw.jsonc",
  ".opencode/open-coding-claw.json",
]

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function deepMerge<T>(base: T, override: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return (override as T) ?? base
  }

  const result: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(override)) {
    const current = result[key]
    if (isPlainObject(current) && isPlainObject(value)) {
      result[key] = deepMerge(current, value)
      continue
    }
    result[key] = value
  }
  return result as T
}

export function resolveConfigPath(projectDir: string): string | undefined {
  for (const relativePath of CONFIG_FILES) {
    const candidate = join(projectDir, relativePath)
    if (existsSync(candidate)) {
      return candidate
    }
  }
  return undefined
}

export function loadOpenCodingClawConfig(projectDir: string): OpenCodingClawConfig {
  const defaults = createDefaultConfig()
  const configPath = resolveConfigPath(projectDir)
  if (!configPath) {
    return defaults
  }

  const raw = readFileSync(configPath, "utf8")
  const parsed = parse(raw) as Partial<OpenCodingClawConfig>
  return deepMerge(defaults, parsed)
}
