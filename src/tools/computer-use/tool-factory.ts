import { tool, type ToolDefinition } from "@opencode-ai/plugin/tool"

import { evaluateComputerUseAction } from "./safety-policy.js"
import { DesktopController } from "./desktop-controller.js"
import type { OpenCodingClawConfig } from "../../shared/types.js"

function json(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

async function guardAction(
  context: Parameters<NonNullable<ToolDefinition["execute"]>>[1],
  config: OpenCodingClawConfig["computerUse"],
  action: Parameters<typeof evaluateComputerUseAction>[0],
): Promise<void> {
  const decision = evaluateComputerUseAction(action, config)
  if (!decision.requiresConfirmation) {
    return
  }

  await context.ask({
    permission: "claw_desktop_risky_action",
    patterns: [json(action)],
    always: [],
    metadata: {
      reason: decision.reason,
      action,
    },
  })
}

export function createComputerUseTools(args: {
  controller: DesktopController
  config: OpenCodingClawConfig["computerUse"]
}): Record<string, ToolDefinition> {
  const claw_desktop_status = tool({
    description: "Inspect desktop-control availability, Python runtime detection, and optional OCR/window packages.",
    args: {},
    execute: async () => json(await args.controller.status()),
  })

  const claw_desktop_snapshot = tool({
    description: "Capture a full-screen or regional screenshot of the local desktop, optionally with OCR.",
    args: {
      path: tool.schema.string().optional().describe("Optional output image path."),
      x: tool.schema.number().int().optional().describe("Optional capture region x."),
      y: tool.schema.number().int().optional().describe("Optional capture region y."),
      width: tool.schema.number().int().optional().describe("Optional capture region width."),
      height: tool.schema.number().int().optional().describe("Optional capture region height."),
      ocr: tool.schema.boolean().optional().describe("Run OCR on the captured image when available."),
    },
    execute: async (input) => {
      const region = [input.x, input.y, input.width, input.height].every((value) => typeof value === "number")
        ? [input.x!, input.y!, input.width!, input.height!] as [number, number, number, number]
        : undefined
      return json(await args.controller.snapshot({ path: input.path, region, ocr: input.ocr }))
    },
  })

  const claw_desktop_mouse_move = tool({
    description: "Move the real mouse cursor on the local desktop.",
    args: {
      x: tool.schema.number().int().describe("Target x coordinate."),
      y: tool.schema.number().int().describe("Target y coordinate."),
      duration_ms: tool.schema.number().int().optional().describe("Optional move duration in milliseconds."),
    },
    execute: async (input) => {
      return json(await args.controller.moveMouse({
        x: input.x,
        y: input.y,
        durationMs: input.duration_ms,
      }))
    },
  })

  const claw_desktop_click = tool({
    description: "Perform a real desktop mouse click or double click.",
    args: {
      x: tool.schema.number().int().optional().describe("Optional x coordinate."),
      y: tool.schema.number().int().optional().describe("Optional y coordinate."),
      button: tool.schema.enum(["left", "middle", "right"]).optional().describe("Mouse button."),
      clicks: tool.schema.number().int().optional().describe("Number of clicks. Use 2 for double click."),
      interval_ms: tool.schema.number().int().optional().describe("Delay between repeated clicks."),
    },
    execute: async (input) => {
      return json(await args.controller.click({
        x: input.x,
        y: input.y,
        button: input.button,
        clicks: input.clicks,
        intervalMs: input.interval_ms,
      }))
    },
  })

  const claw_desktop_drag = tool({
    description: "Drag the real mouse cursor to a target point.",
    args: {
      x: tool.schema.number().int().describe("Target x coordinate."),
      y: tool.schema.number().int().describe("Target y coordinate."),
      button: tool.schema.enum(["left", "middle", "right"]).optional().describe("Mouse button."),
      duration_ms: tool.schema.number().int().optional().describe("Drag duration in milliseconds."),
    },
    execute: async (input) => {
      return json(await args.controller.drag({
        x: input.x,
        y: input.y,
        button: input.button,
        durationMs: input.duration_ms,
      }))
    },
  })

  const claw_desktop_scroll = tool({
    description: "Scroll the real desktop mouse wheel.",
    args: {
      clicks: tool.schema.number().int().describe("Scroll delta. Positive is up, negative is down."),
      x: tool.schema.number().int().optional().describe("Optional x coordinate."),
      y: tool.schema.number().int().optional().describe("Optional y coordinate."),
    },
    execute: async (input) => {
      return json(await args.controller.scroll(input))
    },
  })

  const claw_desktop_type = tool({
    description: "Type text into the active desktop target using the real keyboard.",
    args: {
      text: tool.schema.string().describe("Text to type."),
      interval_ms: tool.schema.number().int().optional().describe("Delay between characters in milliseconds."),
    },
    execute: async (input, context) => {
      await guardAction(context, args.config, { type: "keyboard-type", value: input.text })
      return json(await args.controller.typeText({
        text: input.text,
        intervalMs: input.interval_ms,
      }))
    },
  })

  const claw_desktop_press_keys = tool({
    description: "Press one or more keyboard keys, optionally as a hotkey chord.",
    args: {
      keys: tool.schema.array(tool.schema.string()).min(1).describe("Keys to press."),
      presses: tool.schema.number().int().optional().describe("Repeat count for plain key presses."),
      interval_ms: tool.schema.number().int().optional().describe("Delay between repeated presses."),
      as_hotkey: tool.schema.boolean().optional().describe("Treat the keys as a simultaneous shortcut."),
    },
    execute: async (input, context) => {
      await guardAction(context, args.config, {
        type: input.as_hotkey ? "keyboard-shortcut" : "keyboard-press",
        value: input.keys.join("+"),
      })
      return json(await args.controller.pressKeys({
        keys: input.keys,
        presses: input.presses,
        intervalMs: input.interval_ms,
        asHotkey: input.as_hotkey,
      }))
    },
  })

  const claw_desktop_launch_app = tool({
    description: "Launch a desktop application on the local machine.",
    args: {
      target: tool.schema.string().describe("Application path or application name."),
      args: tool.schema.array(tool.schema.string()).optional().describe("Optional application arguments."),
    },
    execute: async (input) => {
      return json(await args.controller.launchApp({
        target: input.target,
        args: input.args,
      }))
    },
  })

  const claw_desktop_open = tool({
    description: "Open a local path or URL with the platform default desktop handler.",
    args: {
      target: tool.schema.string().describe("Path or URL to open."),
    },
    execute: async (input) => {
      return json(await args.controller.openPath({ target: input.target }))
    },
  })

  const claw_desktop_windows = tool({
    description: "List known desktop windows when the optional window-control package is available.",
    args: {},
    execute: async () => json(await args.controller.listWindows()),
  })

  const claw_desktop_ui_tree = tool({
    description: "Read the semantic desktop accessibility tree when a platform accessibility provider is available.",
    args: {
      app: tool.schema.string().optional().describe("Optional application/process name."),
      window_title: tool.schema.string().optional().describe("Optional window title filter."),
      max_depth: tool.schema.number().int().optional().describe("Maximum traversal depth."),
      active_only: tool.schema.boolean().optional().describe("Restrict results to active windows when possible."),
    },
    execute: async (input) => {
      return json(await args.controller.uiTree({
        app: input.app,
        windowTitle: input.window_title,
        maxDepth: input.max_depth,
        activeOnly: input.active_only,
      }))
    },
  })

  const claw_desktop_find_element = tool({
    description: "Find semantic desktop UI elements by app, window, role, name, or automation id.",
    args: {
      app: tool.schema.string().optional().describe("Optional application/process name."),
      window_title: tool.schema.string().optional().describe("Optional window title filter."),
      role: tool.schema.string().optional().describe("Optional element role, such as button or edit."),
      name: tool.schema.string().optional().describe("Optional visible element name."),
      automation_id: tool.schema.string().optional().describe("Optional automation id when supported."),
      exact: tool.schema.boolean().optional().describe("Require exact matching."),
      max_results: tool.schema.number().int().optional().describe("Maximum number of matches."),
    },
    execute: async (input) => {
      return json(await args.controller.findElements({
        app: input.app,
        windowTitle: input.window_title,
        role: input.role,
        name: input.name,
        automationId: input.automation_id,
        exact: input.exact,
        maxResults: input.max_results,
      }))
    },
  })

  const claw_desktop_click_element = tool({
    description: "Click a semantic desktop UI element instead of using raw coordinates.",
    args: {
      app: tool.schema.string().optional().describe("Optional application/process name."),
      window_title: tool.schema.string().optional().describe("Optional window title filter."),
      role: tool.schema.string().optional().describe("Optional element role."),
      name: tool.schema.string().optional().describe("Optional visible element name."),
      automation_id: tool.schema.string().optional().describe("Optional automation id when supported."),
      exact: tool.schema.boolean().optional().describe("Require exact matching."),
      index: tool.schema.number().int().optional().describe("Zero-based match index."),
    },
    execute: async (input) => {
      return json(await args.controller.clickElement({
        app: input.app,
        windowTitle: input.window_title,
        role: input.role,
        name: input.name,
        automationId: input.automation_id,
        exact: input.exact,
        index: input.index,
      }))
    },
  })

  const claw_desktop_type_into_element = tool({
    description: "Type or set text into a semantic desktop UI element such as an input field.",
    args: {
      text: tool.schema.string().describe("Text to place into the target element."),
      app: tool.schema.string().optional().describe("Optional application/process name."),
      window_title: tool.schema.string().optional().describe("Optional window title filter."),
      role: tool.schema.string().optional().describe("Optional element role."),
      name: tool.schema.string().optional().describe("Optional visible element name."),
      automation_id: tool.schema.string().optional().describe("Optional automation id when supported."),
      exact: tool.schema.boolean().optional().describe("Require exact matching."),
      index: tool.schema.number().int().optional().describe("Zero-based match index."),
      append: tool.schema.boolean().optional().describe("Append instead of replace when supported."),
    },
    execute: async (input, context) => {
      await guardAction(context, args.config, { type: "keyboard-type", value: input.text })
      return json(await args.controller.typeIntoElement({
        text: input.text,
        app: input.app,
        windowTitle: input.window_title,
        role: input.role,
        name: input.name,
        automationId: input.automation_id,
        exact: input.exact,
        index: input.index,
        append: input.append,
      }))
    },
  })

  const claw_desktop_focus_window = tool({
    description: "Activate a desktop window by title when window-control support is available.",
    args: {
      title: tool.schema.string().describe("Window title or partial title."),
      exact: tool.schema.boolean().optional().describe("Require an exact title match."),
    },
    execute: async (input) => {
      return json(await args.controller.focusWindow(input))
    },
  })

  return {
    claw_desktop_status,
    claw_desktop_snapshot,
    claw_desktop_mouse_move,
    claw_desktop_click,
    claw_desktop_drag,
    claw_desktop_scroll,
    claw_desktop_type,
    claw_desktop_press_keys,
    claw_desktop_launch_app,
    claw_desktop_open,
    claw_desktop_windows,
    claw_desktop_ui_tree,
    claw_desktop_find_element,
    claw_desktop_click_element,
    claw_desktop_type_into_element,
    claw_desktop_focus_window,
  }
}
