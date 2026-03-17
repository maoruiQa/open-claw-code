#!/usr/bin/env python3
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

try:
    import pyautogui  # type: ignore
    _PYAUTOGUI_ERROR = None
except Exception as exc:  # pragma: no cover
    pyautogui = None
    _PYAUTOGUI_ERROR = str(exc)

try:
    import pywinctl  # type: ignore
    _PYWINCTL_ERROR = None
except Exception as exc:  # pragma: no cover
    pywinctl = None
    _PYWINCTL_ERROR = str(exc)

try:
    import pytesseract  # type: ignore
    _PYTESSERACT_ERROR = None
except Exception as exc:  # pragma: no cover
    pytesseract = None
    _PYTESSERACT_ERROR = str(exc)

try:
    from pywinauto import Desktop as PywinautoDesktop  # type: ignore
    _PYWINAUTO_ERROR = None
except Exception as exc:  # pragma: no cover
    PywinautoDesktop = None
    _PYWINAUTO_ERROR = str(exc)

try:
    import gi  # type: ignore
    gi.require_version("Atspi", "2.0")
    from gi.repository import Atspi  # type: ignore
    _ATSPI_ERROR = None
except Exception as exc:  # pragma: no cover
    Atspi = None
    _ATSPI_ERROR = str(exc)


def ok(result):
    return {"ok": True, "result": result}


def fail(message):
    return {"ok": False, "error": message}


def read_payload():
    raw = sys.stdin.read().strip()
    if not raw:
        return {}
    return json.loads(raw)


def ensure_pyautogui():
    if pyautogui is None:
        raise RuntimeError(
            "pyautogui is not installed or failed to import. Install it with 'pip install pyautogui pillow'. "
            f"Import error: {_PYAUTOGUI_ERROR}"
        )


def ensure_pywinctl():
    if pywinctl is None:
        raise RuntimeError(
            "pywinctl is not installed or failed to import. Install it with 'pip install pywinctl'. "
            f"Import error: {_PYWINCTL_ERROR}"
        )


def ensure_pywinauto():
    if PywinautoDesktop is None:
        raise RuntimeError(
            "pywinauto is not installed or failed to import. Install it with 'pip install pywinauto'. "
            f"Import error: {_PYWINAUTO_ERROR}"
        )


def ensure_atspi():
    if Atspi is None:
        raise RuntimeError(
            "AT-SPI bindings are unavailable. Install PyGObject/AT-SPI support for your Linux desktop. "
            f"Import error: {_ATSPI_ERROR}"
        )


def configure(payload):
    cfg = payload.get("config") or {}
    if pyautogui is None:
        return
    pyautogui.FAILSAFE = bool(cfg.get("fail_safe", True))
    pyautogui.PAUSE = 0


def semantic_provider():
    if sys.platform.startswith("win") and PywinautoDesktop is not None:
        return "windows-uia"
    if sys.platform == "darwin":
        return "macos-system-events"
    if sys.platform.startswith("linux") and Atspi is not None:
        return "linux-atspi"
    return None


def action_status(_payload):
    notes = []
    if sys.platform == "darwin":
      notes.append("macOS requires Accessibility permission for keyboard/mouse control and Screen Recording permission for screenshots.")
    elif sys.platform.startswith("linux"):
      notes.append("Linux desktop control expects a graphical session. Some environments may also require xclip/xsel/scrot or equivalent packages.")
    elif sys.platform.startswith("win"):
      notes.append("Windows desktop control works best in an unlocked interactive desktop session.")

    if _PYAUTOGUI_ERROR:
      notes.append("pyautogui import failed: " + _PYAUTOGUI_ERROR)
    if _PYWINCTL_ERROR:
      notes.append("pywinctl import failed: " + _PYWINCTL_ERROR)
    if _PYTESSERACT_ERROR:
      notes.append("pytesseract import failed: " + _PYTESSERACT_ERROR)

    result = {
        "platform": sys.platform,
        "python": {
            "command": sys.executable,
            "version": sys.version.split()[0],
        },
        "capabilities": {
            "pyautogui": pyautogui is not None,
            "pywinctl": pywinctl is not None,
            "pytesseract": pytesseract is not None,
            "pywinauto": PywinautoDesktop is not None,
            "atspi": Atspi is not None,
            "macSystemEvents": sys.platform == "darwin",
        },
        "semanticProvider": semantic_provider(),
        "notes": notes,
    }

    if pyautogui is not None:
        try:
            size = pyautogui.size()
            position = pyautogui.position()
            result["screenSize"] = {"width": int(size.width), "height": int(size.height)}
            result["mousePosition"] = {"x": int(position.x), "y": int(position.y)}
        except Exception as exc:
            result["notes"].append(f"pyautogui runtime check failed: {exc}")

    return ok(result)


def normalize_role(role):
    if role is None:
        return None
    return str(role).strip().lower().replace("_", " ").replace("-", " ")


def string_matches(actual, expected, exact=False):
    if expected in (None, ""):
        return True
    actual_value = "" if actual is None else str(actual)
    if exact:
        return actual_value == str(expected)
    return str(expected).lower() in actual_value.lower()


def role_matches(actual, expected, exact=False):
    if expected in (None, ""):
        return True
    actual_value = normalize_role(actual) or ""
    expected_value = normalize_role(expected) or ""
    if exact:
        return actual_value == expected_value
    return expected_value in actual_value


def filter_match(item, payload):
    exact = bool(payload.get("exact", False))
    if not string_matches(item.get("app"), payload.get("app"), exact):
        return False
    if not string_matches(item.get("windowTitle"), payload.get("window_title"), exact):
        return False
    if not role_matches(item.get("role"), payload.get("role"), exact):
        return False
    if not string_matches(item.get("name"), payload.get("name"), exact):
        return False
    if not string_matches(item.get("automationId"), payload.get("automation_id"), exact):
        return False
    return True


def clip_results(items, payload):
    max_results = int(payload.get("max_results", 10))
    return items[:max_results]


def pick_match(items, payload):
    matches = [item for item in items if filter_match(item, payload)]
    index = int(payload.get("index", 0))
    if index < 0 or index >= len(matches):
        raise RuntimeError("No matching desktop element found for the requested selector.")
    return matches[index]


def rect_to_dict(rect) -> Optional[Dict[str, int]]:
    if rect is None:
        return None
    try:
        left = int(getattr(rect, "left", getattr(rect, "x", 0)))
        top = int(getattr(rect, "top", getattr(rect, "y", 0)))
        right = int(getattr(rect, "right", left))
        bottom = int(getattr(rect, "bottom", top))
        return {
            "left": left,
            "top": top,
            "width": max(right - left, 0),
            "height": max(bottom - top, 0),
        }
    except Exception:
        return None


def window_reference_from_title(title):
    if not title:
        return None
    return {"windowTitle": title}


def windows_uia_root_elements(payload):
    ensure_pywinauto()
    desktop = PywinautoDesktop(backend="uia")
    windows = desktop.windows()
    if payload.get("window_title"):
        windows = [window for window in windows if string_matches(window.window_text(), payload.get("window_title"), bool(payload.get("exact", False)))]
    return windows


def serialize_uia_wrapper(wrapper, depth, max_depth, app_name=None, window_title=None):
    try:
        element_info = wrapper.element_info
    except Exception:
        element_info = None

    name = None
    try:
        name = wrapper.window_text()
    except Exception:
        name = getattr(element_info, "name", None) if element_info else None

    role = None
    if element_info is not None:
        role = getattr(element_info, "control_type", None) or getattr(element_info, "class_name", None)
    if not role:
        try:
            role = wrapper.friendly_class_name()
        except Exception:
            role = None

    automation_id = getattr(element_info, "automation_id", None) if element_info else None
    rect = None
    try:
        rect = rect_to_dict(wrapper.rectangle())
    except Exception:
        rect = None

    item = {
        "provider": "windows-uia",
        "name": name,
        "role": role,
        "automationId": automation_id,
        "app": app_name,
        "windowTitle": window_title or name,
        "bounds": rect,
        "children": [],
    }

    if depth >= max_depth:
        return item

    try:
        children = wrapper.children()
    except Exception:
        children = []

    child_items = []
    for child in children:
        try:
            child_items.append(serialize_uia_wrapper(child, depth + 1, max_depth, app_name, window_title or name))
        except Exception:
            continue
    item["children"] = child_items
    return item


def flatten_uia_tree(node):
    items = []
    copy = {key: value for key, value in node.items() if key != "children"}
    items.append(copy)
    for child in node.get("children", []):
        items.extend(flatten_uia_tree(child))
    return items


def windows_uia_tree(payload):
    max_depth = int(payload.get("max_depth", 3))
    roots = []
    flat = []
    for wrapper in windows_uia_root_elements(payload):
        app_name = None
        try:
            process_id = wrapper.process_id()
            app_name = f"pid:{process_id}"
        except Exception:
            app_name = None
        root = serialize_uia_wrapper(wrapper, 0, max_depth, app_name, wrapper.window_text())
        roots.append(root)
        flat.extend(flatten_uia_tree(root))
    return {"provider": "windows-uia", "roots": roots, "flat": flat}


def find_uia_wrappers(payload):
    matches = []
    for window in windows_uia_root_elements(payload):
        title = None
        try:
            title = window.window_text()
        except Exception:
            title = None
        try:
            descendants = [window, *window.descendants()]
        except Exception:
            descendants = [window]
        for wrapper in descendants:
            try:
                info = serialize_uia_wrapper(wrapper, 0, 0, None, title)
            except Exception:
                continue
            if filter_match(info, payload):
                matches.append({"info": info, "wrapper": wrapper})
    return matches


def action_ui_tree_windows(payload):
    return ok(windows_uia_tree(payload))


def action_find_element_windows(payload):
    matches = [match["info"] for match in find_uia_wrappers(payload)]
    return ok(clip_results(matches, payload))


def action_click_element_windows(payload):
    match = pick_match([item["info"] for item in find_uia_wrappers(payload)], payload)
    wrappers = find_uia_wrappers(payload)
    selected = None
    filtered = [item for item in wrappers if item["info"] == match]
    if filtered:
        selected = filtered[0]["wrapper"]
    if selected is None:
        raise RuntimeError("Matching desktop element disappeared before click.")
    if hasattr(selected, "click_input"):
        selected.click_input()
    else:
        selected.set_focus()
        pyautogui.press("enter")
    return ok(match)


def action_type_into_element_windows(payload):
    wrappers = find_uia_wrappers(payload)
    match = pick_match([item["info"] for item in wrappers], payload)
    filtered = [item for item in wrappers if item["info"] == match]
    if not filtered:
        raise RuntimeError("Matching desktop element disappeared before typing.")
    wrapper = filtered[0]["wrapper"]
    text = payload["text"]
    append = bool(payload.get("append", False))
    if hasattr(wrapper, "set_edit_text"):
        try:
            wrapper.set_focus()
            current = ""
            if append and hasattr(wrapper, "texts"):
                texts = wrapper.texts()
                if texts:
                    current = texts[0]
            wrapper.set_edit_text((current or "") + text if append else text)
            return ok({**match, "text": text})
        except Exception:
            pass
    wrapper.set_focus()
    if not append:
        try:
            wrapper.type_keys("^a{BACKSPACE}", set_foreground=True)
        except Exception:
            pyautogui.hotkey("ctrl", "a")
            pyautogui.press("backspace")
    try:
        wrapper.type_keys(text, with_spaces=True, set_foreground=True)
    except Exception:
        pyautogui.write(text)
    return ok({**match, "text": text})


def linux_collect_children(node):
    try:
        count = node.get_child_count()
    except Exception:
        return []
    return [node.get_child_at_index(i) for i in range(count)]


def linux_app_name(node):
    try:
        app = node.get_application()
        if app:
            return app.get_name()
    except Exception:
        return None
    return None


def linux_bounds(node):
    try:
        component = node.get_component()
        extents = component.get_extents(Atspi.CoordType.SCREEN)
        return {
            "left": int(extents.x),
            "top": int(extents.y),
            "width": int(extents.width),
            "height": int(extents.height),
        }
    except Exception:
        return None


def serialize_atspi_node(node, depth, max_depth, window_title=None):
    item = {
        "provider": "linux-atspi",
        "name": node.get_name(),
        "role": node.get_role_name(),
        "automationId": None,
        "app": linux_app_name(node),
        "windowTitle": window_title or node.get_name(),
        "bounds": linux_bounds(node),
        "children": [],
    }
    if depth >= max_depth:
        return item
    children = []
    for child in linux_collect_children(node):
        try:
            children.append(serialize_atspi_node(child, depth + 1, max_depth, window_title or node.get_name()))
        except Exception:
            continue
    item["children"] = children
    return item


def atspi_root_nodes(payload):
    ensure_atspi()
    desktop = Atspi.get_desktop(0)
    roots = []
    for app_index in range(desktop.get_child_count()):
        app = desktop.get_child_at_index(app_index)
        if payload.get("app") and not string_matches(app.get_name(), payload.get("app"), bool(payload.get("exact", False))):
            continue
        for child in linux_collect_children(app):
            roots.append(child)
    if payload.get("window_title"):
        roots = [node for node in roots if string_matches(node.get_name(), payload.get("window_title"), bool(payload.get("exact", False)))]
    return roots


def atspi_tree(payload):
    max_depth = int(payload.get("max_depth", 3))
    roots = []
    flat = []
    for node in atspi_root_nodes(payload):
        root = serialize_atspi_node(node, 0, max_depth, node.get_name())
        roots.append(root)
        flat.extend(flatten_uia_tree(root))
    return {"provider": "linux-atspi", "roots": roots, "flat": flat}


def collect_atspi_matches(payload):
    matches = []
    for root in atspi_root_nodes(payload):
        stack = [root]
        while stack:
            node = stack.pop()
            info = serialize_atspi_node(node, 0, 0, root.get_name())
            if filter_match(info, payload):
                matches.append({"info": info, "node": node})
            stack.extend(reversed(linux_collect_children(node)))
    return matches


def action_ui_tree_linux(payload):
    return ok(atspi_tree(payload))


def action_find_element_linux(payload):
    matches = [item["info"] for item in collect_atspi_matches(payload)]
    return ok(clip_results(matches, payload))


def action_click_element_linux(payload):
    matches = collect_atspi_matches(payload)
    match = pick_match([item["info"] for item in matches], payload)
    selected = [item for item in matches if item["info"] == match][0]["node"]
    try:
        action = selected.get_action()
        for index in range(action.get_n_actions()):
            name = action.get_action_name(index).lower()
            if name in {"click", "press", "activate"}:
                action.do_action(index)
                return ok(match)
    except Exception:
        pass
    bounds = match.get("bounds")
    if bounds and pyautogui is not None:
        pyautogui.click(bounds["left"] + max(bounds["width"] // 2, 1), bounds["top"] + max(bounds["height"] // 2, 1))
        return ok(match)
    raise RuntimeError("No clickable accessibility action was available for the selected Linux element.")


def action_type_into_element_linux(payload):
    matches = collect_atspi_matches(payload)
    match = pick_match([item["info"] for item in matches], payload)
    selected = [item for item in matches if item["info"] == match][0]["node"]
    text = payload["text"]
    append = bool(payload.get("append", False))
    try:
        editable = selected.get_editable_text()
        if editable is not None:
            current = ""
            try:
                text_iface = selected.get_text()
                current = text_iface.get_text(0, -1)
            except Exception:
                current = ""
            editable.set_text_contents((current if append else "") + text)
            return ok({**match, "text": text})
    except Exception:
        pass
    bounds = match.get("bounds")
    if bounds and pyautogui is not None:
        pyautogui.click(bounds["left"] + max(bounds["width"] // 2, 1), bounds["top"] + max(bounds["height"] // 2, 1))
        if not append:
            pyautogui.hotkey("ctrl", "a")
            pyautogui.press("backspace")
        pyautogui.write(text)
        return ok({**match, "text": text})
    raise RuntimeError("No editable accessibility interface was available for the selected Linux element.")


def run_osascript(script):
    result = subprocess.run(["osascript", "-e", script], check=True, capture_output=True, text=True)
    return result.stdout.strip()


def mac_role_to_class(role):
    mapping = {
        "button": "button",
        "checkbox": "checkbox",
        "text field": "text field",
        "textfield": "text field",
        "input": "text field",
        "radio button": "radio button",
        "menu item": "menu item",
        "pop up button": "pop up button",
        "tab group": "tab group",
        "group": "group",
        "window": "window",
    }
    return mapping.get(normalize_role(role), "UI element")


def action_ui_tree_macos(payload):
    app_name = payload.get("app")
    if not app_name:
        raise RuntimeError("macOS semantic tree currently requires an explicit app name.")
    script = f'''
tell application "System Events"
  tell process "{app_name}"
    set outputLines to {{}}
    repeat with w in windows
      set windowName to ""
      try
        set windowName to name of w
      end try
      if "{payload.get("window_title", "")}" is "" or windowName contains "{payload.get("window_title", "")}" then
        set end of outputLines to "window" & tab & windowName
        try
          set allElements to entire contents of w
          repeat with e in allElements
            try
              set end of outputLines to (class of e as text) & tab & windowName & tab & (name of e as text)
            end try
          end repeat
        end try
      end if
    end repeat
    return outputLines as string
  end tell
end tell
'''
    raw = run_osascript(script)
    lines = [line for line in raw.split(", ") if line]
    items = []
    for line in lines:
      parts = line.split("\t")
      if len(parts) >= 2:
        role = parts[0]
        window_title = parts[1]
        name = parts[2] if len(parts) > 2 else window_title
        items.append({
            "provider": "macos-system-events",
            "app": app_name,
            "windowTitle": window_title,
            "role": role,
            "name": name,
            "automationId": None,
            "bounds": None,
        })
    return ok({"provider": "macos-system-events", "roots": [], "flat": items})


def mac_semantic_matches(payload):
    tree = action_ui_tree_macos(payload)["result"]["flat"]
    return [item for item in tree if filter_match(item, payload)]


def action_find_element_macos(payload):
    return ok(clip_results(mac_semantic_matches(payload), payload))


def action_click_element_macos(payload):
    match = pick_match(mac_semantic_matches(payload), payload)
    role_class = mac_role_to_class(match.get("role"))
    app_name = match.get("app")
    window_title = match.get("windowTitle")
    name = match.get("name") or ""
    script = f'''
tell application "System Events"
  tell process "{app_name}"
    tell window "{window_title}"
      click first {role_class} whose name is "{name}"
    end tell
  end tell
end tell
'''
    run_osascript(script)
    return ok(match)


def action_type_into_element_macos(payload):
    match = pick_match(mac_semantic_matches(payload), payload)
    role_class = mac_role_to_class(match.get("role"))
    app_name = match.get("app")
    window_title = match.get("windowTitle")
    name = match.get("name") or ""
    text = payload["text"].replace('"', '\\"')
    script = f'''
tell application "System Events"
  tell process "{app_name}"
    tell window "{window_title}"
      set value of first {role_class} whose name is "{name}" to "{text}"
    end tell
  end tell
end tell
'''
    run_osascript(script)
    return ok({**match, "text": payload["text"]})


def action_ui_tree(payload):
    provider = semantic_provider()
    if provider == "windows-uia":
        return action_ui_tree_windows(payload)
    if provider == "linux-atspi":
        return action_ui_tree_linux(payload)
    if provider == "macos-system-events":
        return action_ui_tree_macos(payload)
    raise RuntimeError("No semantic desktop accessibility provider is available on this machine.")


def action_find_element(payload):
    provider = semantic_provider()
    if provider == "windows-uia":
        return action_find_element_windows(payload)
    if provider == "linux-atspi":
        return action_find_element_linux(payload)
    if provider == "macos-system-events":
        return action_find_element_macos(payload)
    raise RuntimeError("No semantic desktop accessibility provider is available on this machine.")


def action_click_element(payload):
    provider = semantic_provider()
    if provider == "windows-uia":
        return action_click_element_windows(payload)
    if provider == "linux-atspi":
        return action_click_element_linux(payload)
    if provider == "macos-system-events":
        return action_click_element_macos(payload)
    raise RuntimeError("No semantic desktop accessibility provider is available on this machine.")


def action_type_into_element(payload):
    provider = semantic_provider()
    if provider == "windows-uia":
        return action_type_into_element_windows(payload)
    if provider == "linux-atspi":
        return action_type_into_element_linux(payload)
    if provider == "macos-system-events":
        return action_type_into_element_macos(payload)
    raise RuntimeError("No semantic desktop accessibility provider is available on this machine.")


def action_screenshot(payload):
    ensure_pyautogui()
    path = payload["path"]
    region = payload.get("region")
    image = pyautogui.screenshot(region=tuple(region) if region else None)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    image.save(path)
    result = {"path": path, "width": image.width, "height": image.height}
    if payload.get("ocr"):
        if pytesseract is None:
            result["ocr"] = None
            result["ocrError"] = (
                "pytesseract is unavailable. Install 'pip install pytesseract' and the Tesseract OCR binary."
            )
        else:
            result["ocr"] = pytesseract.image_to_string(image)
    return ok(result)


def action_mouse_move(payload):
    ensure_pyautogui()
    pyautogui.moveTo(int(payload["x"]), int(payload["y"]), duration=max(float(payload.get("duration_ms", 0)) / 1000.0, 0))
    return ok({"x": int(payload["x"]), "y": int(payload["y"])})


def action_mouse_click(payload):
    ensure_pyautogui()
    kwargs = {
        "button": payload.get("button", "left"),
        "clicks": int(payload.get("clicks", 1)),
        "interval": max(float(payload.get("interval_ms", 0)) / 1000.0, 0),
    }
    if payload.get("x") is not None and payload.get("y") is not None:
        kwargs["x"] = int(payload["x"])
        kwargs["y"] = int(payload["y"])
    pyautogui.click(**kwargs)
    pos = pyautogui.position()
    return ok({"x": int(pos.x), "y": int(pos.y), "button": kwargs["button"], "clicks": kwargs["clicks"]})


def action_mouse_drag(payload):
    ensure_pyautogui()
    pyautogui.dragTo(
        int(payload["x"]),
        int(payload["y"]),
        duration=max(float(payload.get("duration_ms", 300)) / 1000.0, 0),
        button=payload.get("button", "left"),
    )
    pos = pyautogui.position()
    return ok({"x": int(pos.x), "y": int(pos.y), "button": payload.get("button", "left")})


def action_mouse_scroll(payload):
    ensure_pyautogui()
    clicks = int(payload["clicks"])
    x = payload.get("x")
    y = payload.get("y")
    if x is not None and y is not None:
        pyautogui.scroll(clicks, x=int(x), y=int(y))
    else:
        pyautogui.scroll(clicks)
    return ok({"clicks": clicks, "x": x, "y": y})


def action_keyboard_type(payload):
    ensure_pyautogui()
    pyautogui.write(payload["text"], interval=max(float(payload.get("interval_ms", 0)) / 1000.0, 0))
    return ok({"text": payload["text"]})


def action_keyboard_press(payload):
    ensure_pyautogui()
    keys = payload["keys"]
    presses = int(payload.get("presses", 1))
    interval = max(float(payload.get("interval_ms", 0)) / 1000.0, 0)
    if len(keys) == 1:
        pyautogui.press(keys[0], presses=presses, interval=interval)
    else:
        for _ in range(presses):
            pyautogui.press(keys, interval=interval)
    return ok({"keys": keys, "presses": presses})


def action_keyboard_hotkey(payload):
    ensure_pyautogui()
    pyautogui.hotkey(*payload["keys"])
    return ok({"keys": payload["keys"]})


def action_launch_app(payload):
    target = payload["target"]
    args = payload.get("args") or []
    if sys.platform.startswith("win"):
        subprocess.Popen([target, *args], shell=False)
    elif sys.platform == "darwin":
        if Path(target).exists():
            subprocess.Popen(["open", target, *args], shell=False)
        else:
            subprocess.Popen(["open", "-a", target, "--args", *args], shell=False)
    else:
        subprocess.Popen([target, *args], shell=False)
    return ok({"target": target, "args": args})


def action_open_path(payload):
    target = payload["target"]
    if sys.platform.startswith("win"):
        os.startfile(target)  # type: ignore[attr-defined]
    elif sys.platform == "darwin":
        subprocess.Popen(["open", target], shell=False)
    else:
        subprocess.Popen(["xdg-open", target], shell=False)
    return ok({"target": target})


def serialize_window(window):
    app_name = None
    if hasattr(window, "getAppName"):
        try:
            app_name = window.getAppName()
        except Exception:
            app_name = None
    return {
        "title": getattr(window, "title", ""),
        "active": bool(getattr(window, "isActive", False)),
        "visible": bool(getattr(window, "isVisible", False)),
        "minimized": bool(getattr(window, "isMinimized", False)),
        "maximized": bool(getattr(window, "isMaximized", False)),
        "left": int(getattr(window, "left", 0)),
        "top": int(getattr(window, "top", 0)),
        "width": int(getattr(window, "width", 0)),
        "height": int(getattr(window, "height", 0)),
        "app": app_name,
    }


def action_list_windows(_payload):
    ensure_pywinctl()
    return ok([serialize_window(window) for window in pywinctl.getAllWindows()])


def action_focus_window(payload):
    ensure_pywinctl()
    title = payload["title"]
    exact = bool(payload.get("exact", False))
    windows = pywinctl.getWindowsWithTitle(title)
    if exact:
        windows = [window for window in windows if getattr(window, "title", "") == title]
    if not windows:
        raise RuntimeError(f"No desktop window matched '{title}'.")
    window = windows[0]
    try:
        if hasattr(window, "restore") and getattr(window, "isMinimized", False):
            window.restore()
    except Exception:
        pass
    window.activate()
    return ok(serialize_window(window))


ACTIONS = {
    "status": action_status,
    "screenshot": action_screenshot,
    "mouse_move": action_mouse_move,
    "mouse_click": action_mouse_click,
    "mouse_drag": action_mouse_drag,
    "mouse_scroll": action_mouse_scroll,
    "keyboard_type": action_keyboard_type,
    "keyboard_press": action_keyboard_press,
    "keyboard_hotkey": action_keyboard_hotkey,
    "launch_app": action_launch_app,
    "open_path": action_open_path,
    "list_windows": action_list_windows,
    "ui_tree": action_ui_tree,
    "find_element": action_find_element,
    "click_element": action_click_element,
    "type_into_element": action_type_into_element,
    "focus_window": action_focus_window,
}


def main():
    if len(sys.argv) < 2:
        print(json.dumps(fail("Missing desktop driver action.")))
        sys.exit(1)

    action_name = sys.argv[1]
    if action_name not in ACTIONS:
        print(json.dumps(fail(f"Unknown desktop driver action: {action_name}")))
        sys.exit(1)

    payload = read_payload()
    configure(payload)

    try:
        result = ACTIONS[action_name](payload)
    except Exception as exc:
        result = fail(str(exc))

    print(json.dumps(result))


if __name__ == "__main__":
    main()
