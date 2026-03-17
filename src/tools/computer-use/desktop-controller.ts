import { mkdirSync } from "node:fs"
import { spawn } from "node:child_process"
import { dirname, isAbsolute, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import type { OpenCodingClawConfig } from "../../shared/types.js"

type DesktopStatus = {
  ok: boolean
  platform: string
  python: {
    command: string
    version: string
  }
  capabilities: {
    pyautogui: boolean
    pywinctl: boolean
    pytesseract: boolean
    pywinauto?: boolean
    atspi?: boolean
    macSystemEvents?: boolean
  }
  semanticProvider?: string | null
  notes: string[]
  screenSize?: {
    width: number
    height: number
  }
  mousePosition?: {
    x: number
    y: number
  }
}

type DesktopWindow = {
  title: string
  active?: boolean
  visible?: boolean
  minimized?: boolean
  maximized?: boolean
  left?: number
  top?: number
  width?: number
  height?: number
  app?: string | null
}

type DesktopResponse<T> = {
  ok: boolean
  result?: T
  error?: string
}

const DEFAULT_TIMEOUT_MS = 30_000

function scriptPath(): string {
  return fileURLToPath(new URL("../../../../runtime/desktop_driver.py", import.meta.url))
}

function isWin(): boolean {
  return process.platform === "win32"
}

function defaultPythonCandidates(): string[][] {
  if (isWin()) {
    return [
      ["py", "-3"],
      ["python"],
    ]
  }

  return [
    ["python3"],
    ["python"],
  ]
}

export class DesktopController {
  private detectedPython?: string[]

  constructor(
    private readonly projectDir: string,
    private readonly config: OpenCodingClawConfig["computerUse"],
  ) {}

  async status(): Promise<DesktopStatus> {
    return this.invoke<DesktopStatus>("status", {})
  }

  async snapshot(input: {
    path?: string
    region?: [number, number, number, number]
    ocr?: boolean
  }): Promise<Record<string, unknown>> {
    const outputPath = this.resolveScreenshotPath(input.path)
    return this.invoke("screenshot", {
      path: outputPath,
      region: input.region,
      ocr: input.ocr ?? this.config.defaultSnapshotOcr,
    })
  }

  async moveMouse(input: {
    x: number
    y: number
    durationMs?: number
  }): Promise<Record<string, unknown>> {
    return this.invoke("mouse_move", {
      x: input.x,
      y: input.y,
      duration_ms: input.durationMs ?? 0,
    })
  }

  async click(input: {
    x?: number
    y?: number
    button?: "left" | "middle" | "right"
    clicks?: number
    intervalMs?: number
  }): Promise<Record<string, unknown>> {
    return this.invoke("mouse_click", {
      x: input.x,
      y: input.y,
      button: input.button ?? "left",
      clicks: input.clicks ?? 1,
      interval_ms: input.intervalMs ?? 0,
    })
  }

  async drag(input: {
    x: number
    y: number
    button?: "left" | "middle" | "right"
    durationMs?: number
  }): Promise<Record<string, unknown>> {
    return this.invoke("mouse_drag", {
      x: input.x,
      y: input.y,
      button: input.button ?? "left",
      duration_ms: input.durationMs ?? 300,
    })
  }

  async scroll(input: {
    clicks: number
    x?: number
    y?: number
  }): Promise<Record<string, unknown>> {
    return this.invoke("mouse_scroll", input)
  }

  async typeText(input: {
    text: string
    intervalMs?: number
  }): Promise<Record<string, unknown>> {
    return this.invoke("keyboard_type", {
      text: input.text,
      interval_ms: input.intervalMs ?? 0,
    })
  }

  async pressKeys(input: {
    keys: string[]
    presses?: number
    intervalMs?: number
    asHotkey?: boolean
  }): Promise<Record<string, unknown>> {
    if (input.asHotkey) {
      return this.invoke("keyboard_hotkey", {
        keys: input.keys,
      })
    }

    return this.invoke("keyboard_press", {
      keys: input.keys,
      presses: input.presses ?? 1,
      interval_ms: input.intervalMs ?? 0,
    })
  }

  async launchApp(input: {
    target: string
    args?: string[]
  }): Promise<Record<string, unknown>> {
    return this.invoke("launch_app", input)
  }

  async openPath(input: {
    target: string
  }): Promise<Record<string, unknown>> {
    return this.invoke("open_path", input)
  }

  async listWindows(): Promise<DesktopWindow[]> {
    return this.invoke("list_windows", {})
  }

  async uiTree(input: {
    app?: string
    windowTitle?: string
    maxDepth?: number
    activeOnly?: boolean
  }): Promise<Record<string, unknown>> {
    return this.invoke("ui_tree", {
      app: input.app,
      window_title: input.windowTitle,
      max_depth: input.maxDepth ?? 3,
      active_only: input.activeOnly ?? false,
    })
  }

  async findElements(input: {
    app?: string
    windowTitle?: string
    role?: string
    name?: string
    automationId?: string
    exact?: boolean
    maxResults?: number
  }): Promise<Record<string, unknown>[]> {
    return this.invoke("find_element", {
      app: input.app,
      window_title: input.windowTitle,
      role: input.role,
      name: input.name,
      automation_id: input.automationId,
      exact: input.exact ?? false,
      max_results: input.maxResults ?? 10,
    })
  }

  async clickElement(input: {
    app?: string
    windowTitle?: string
    role?: string
    name?: string
    automationId?: string
    exact?: boolean
    index?: number
  }): Promise<Record<string, unknown>> {
    return this.invoke("click_element", {
      app: input.app,
      window_title: input.windowTitle,
      role: input.role,
      name: input.name,
      automation_id: input.automationId,
      exact: input.exact ?? false,
      index: input.index ?? 0,
    })
  }

  async typeIntoElement(input: {
    text: string
    app?: string
    windowTitle?: string
    role?: string
    name?: string
    automationId?: string
    exact?: boolean
    index?: number
    append?: boolean
  }): Promise<Record<string, unknown>> {
    return this.invoke("type_into_element", {
      text: input.text,
      app: input.app,
      window_title: input.windowTitle,
      role: input.role,
      name: input.name,
      automation_id: input.automationId,
      exact: input.exact ?? false,
      index: input.index ?? 0,
      append: input.append ?? false,
    })
  }

  async focusWindow(input: {
    title: string
    exact?: boolean
  }): Promise<Record<string, unknown>> {
    return this.invoke("focus_window", input)
  }

  private resolveScreenshotPath(outputPath?: string): string {
    const configuredBase = isAbsolute(this.config.screenshotDir)
      ? this.config.screenshotDir
      : resolve(this.projectDir, this.config.screenshotDir)
    mkdirSync(configuredBase, { recursive: true })

    if (!outputPath) {
      const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-")
      return join(configuredBase, `desktop-${stamp}.png`)
    }

    const resolvedPath = isAbsolute(outputPath)
      ? outputPath
      : resolve(this.projectDir, outputPath)
    mkdirSync(dirname(resolvedPath), { recursive: true })
    return resolvedPath
  }

  private async invoke<T>(action: string, payload: Record<string, unknown>): Promise<T> {
    const python = await this.detectPython()
    const response = await this.runPython<DesktopResponse<T>>(python, action, {
      ...payload,
      config: {
        fail_safe: true,
      },
    })

    if (!response.ok) {
      throw new Error(response.error ?? "Desktop driver call failed.")
    }

    return response.result as T
  }

  private async detectPython(): Promise<string[]> {
    if (this.detectedPython) {
      return this.detectedPython
    }

    const candidates = this.config.pythonCommand
      ? [this.config.pythonCommand]
      : defaultPythonCandidates()

    for (const candidate of candidates) {
      try {
        await this.runProcess(candidate[0], [...candidate.slice(1), "--version"], undefined, 10_000)
        this.detectedPython = candidate
        return candidate
      } catch {
        continue
      }
    }

    throw new Error(
      isWin()
        ? "Python was not found. Install Python 3 and ensure either 'py -3' or 'python' is available."
        : "Python 3 was not found. Install Python 3 and ensure either 'python3' or 'python' is available.",
    )
  }

  private async runPython<T>(python: string[], action: string, payload: Record<string, unknown>): Promise<T> {
    const [command, ...prefixArgs] = python
    const stdout = await this.runProcess(
      command,
      [...prefixArgs, scriptPath(), action],
      JSON.stringify(payload),
      DEFAULT_TIMEOUT_MS,
    )

    try {
      return JSON.parse(stdout) as T
    } catch (error) {
      throw new Error(
        `Desktop driver returned invalid JSON: ${error instanceof Error ? error.message : String(error)}\n${stdout}`,
      )
    }
  }

  private async runProcess(
    command: string,
    args: string[],
    input?: string,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<string> {
    return new Promise((resolvePromise, rejectPromise) => {
      const child = spawn(command, args, {
        cwd: this.projectDir,
        env: process.env,
        stdio: "pipe",
      })

      const stdout: Buffer[] = []
      const stderr: Buffer[] = []
      const timer = setTimeout(() => {
        child.kill()
        rejectPromise(new Error(`Process timed out after ${timeoutMs}ms: ${command} ${args.join(" ")}`))
      }, timeoutMs)

      child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk))
      child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk))
      child.on("error", (error) => {
        clearTimeout(timer)
        rejectPromise(error)
      })
      child.on("close", (code) => {
        clearTimeout(timer)
        const out = Buffer.concat(stdout).toString("utf8").trim()
        const err = Buffer.concat(stderr).toString("utf8").trim()
        if (code === 0) {
          resolvePromise(out)
          return
        }
        rejectPromise(
          new Error(err || out || `Process exited with code ${code}: ${command} ${args.join(" ")}`),
        )
      })

      if (input) {
        child.stdin.write(input)
      }
      child.stdin.end()
    })
  }
}
