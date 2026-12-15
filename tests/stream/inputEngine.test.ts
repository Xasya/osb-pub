import { afterEach, describe, expect, it, vi } from "vitest"
import { useInputEngine } from "@/stream/input/inputEngine"
import { useStreamStats } from "@/stream/store/useStreamStats"
import { useKeyBindings } from "@/hooks/useKeyBindings"

const listeners = new Map<string, EventListenerOrEventListenerObject>()
const documentListeners = new Map<string, EventListenerOrEventListenerObject>()
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window")
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document")
let visibilityState: DocumentVisibilityState = "visible"

function installWindow() {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) =>
        listeners.set(type, listener),
      ),
      removeEventListener: vi.fn(),
    },
  })
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      get visibilityState() {
        return visibilityState
      },
      addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) =>
        documentListeners.set(type, listener),
      ),
      removeEventListener: vi.fn(),
    },
  })
}

function restoreWindow() {
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow)
  else Reflect.deleteProperty(globalThis, "window")
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument)
  else Reflect.deleteProperty(globalThis, "document")
}

function keyboardEvent(overrides: Partial<KeyboardEvent> = {}): KeyboardEvent {
  return {
    code: "KeyZ",
    key: "z",
    repeat: false,
    timeStamp: 10,
    target: { tagName: "BODY", isContentEditable: false },
    ...overrides,
  } as KeyboardEvent
}

function dispatch(type: string, event: Event | KeyboardEvent) {
  const listener = listeners.get(type)
  if (typeof listener === "function") listener(event)
  else listener?.handleEvent(event)
}

function dispatchDocument(type: string, event: Event) {
  const listener = documentListeners.get(type)
  if (typeof listener === "function") listener(event)
  else listener?.handleEvent(event)
}

afterEach(() => {
  if (useInputEngine.getState().started) useInputEngine.getState().stop()
  useInputEngine.getState().reset()
  useKeyBindings.getState().load()
  listeners.clear()
  documentListeners.clear()
  visibilityState = "visible"
  vi.restoreAllMocks()
  restoreWindow()
})

describe("keyboard input engine", () => {
  it("releases a tracked key after focus moves to an input", () => {
    installWindow()
    const release = vi.spyOn(useStreamStats.getState(), "recordKeyRelease")

    useInputEngine.getState().start()
    dispatch("keydown", keyboardEvent())
    expect(useInputEngine.getState().pressedKeys.has("KeyZ")).toBe(true)

    dispatch(
      "keyup",
      keyboardEvent({
        timeStamp: 25,
        target: { tagName: "INPUT", isContentEditable: false } as unknown as EventTarget,
      }),
    )

    expect(release).toHaveBeenCalledWith({ code: "KeyZ", timestamp: 25, key: "k1" })
    expect(useInputEngine.getState().pressedKeys.size).toBe(0)
  })

  it("releases simultaneous keys when the window loses focus", () => {
    installWindow()
    const release = vi.spyOn(useStreamStats.getState(), "recordKeyRelease")

    useInputEngine.getState().start()
    dispatch("keydown", keyboardEvent())
    dispatch("keydown", keyboardEvent({
      code: "KeyX",
      key: "x",
      timeStamp: 15,
    }))
    dispatch("blur", { timeStamp: 30 } as FocusEvent)

    expect(release).toHaveBeenCalledTimes(2)
    expect(useInputEngine.getState().pressedKeys.size).toBe(0)
  })

  it("uses the key binding captured when the key was pressed", () => {
    installWindow()
    const release = vi.spyOn(useStreamStats.getState(), "recordKeyRelease")

    useInputEngine.getState().start()
    dispatch("keydown", keyboardEvent())
    useKeyBindings.getState().load({ k1: "KeyA", k2: "KeyX" })
    dispatch("keyup", keyboardEvent({ timeStamp: 25 }))

    expect(release).toHaveBeenCalledWith({ code: "KeyZ", timestamp: 25, key: "k1" })
    expect(useInputEngine.getState().pressedKeys.size).toBe(0)
  })

  it("releases tracked keys when the document becomes hidden", () => {
    installWindow()
    const release = vi.spyOn(useStreamStats.getState(), "recordKeyRelease")

    useInputEngine.getState().start()
    dispatch("keydown", keyboardEvent())
    visibilityState = "hidden"
    dispatchDocument("visibilitychange", new Event("visibilitychange"))

    expect(release).toHaveBeenCalledWith(expect.objectContaining({ code: "KeyZ", key: "k1" }))
    expect(useInputEngine.getState().pressedKeys.size).toBe(0)
  })
})
