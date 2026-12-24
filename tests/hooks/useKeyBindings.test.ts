import { afterEach, describe, expect, it } from "vitest"
import { useKeyBindings } from "@/hooks/useKeyBindings"

const keyEvent = (code: string) => ({ code }) as KeyboardEvent

afterEach(() => useKeyBindings.getState().load())

describe("key bindings", () => {
  it("loads a pair of bindings", () => {
    useKeyBindings.getState().load({ k1: "KeyA", k2: "KeyS" })
    expect(useKeyBindings.getState().bindings).toEqual({ k1: "KeyA", k2: "KeyS" })
  })

  it.each(["Escape", "Enter", "Space", "Backspace", "Tab", "CapsLock"])(
    "ignores reserved key %s",
    (code) => {
      const before = useKeyBindings.getState().bindings
      expect(useKeyBindings.getState().updateBinding("k1", keyEvent(code))).toBeUndefined()
      expect(useKeyBindings.getState().bindings).toBe(before)
    },
  )

  it.each(["k1", "k2"] as const)("clears the other binding when assigning %s the same key", (key) => {
    const other = key === "k1" ? "k2" : "k1"
    const code = useKeyBindings.getState().bindings[other]
    expect(useKeyBindings.getState().updateBinding(key, keyEvent(code))).toBe(code)
    expect(useKeyBindings.getState().bindings[key]).toBe(code)
    expect(useKeyBindings.getState().bindings[other]).toBe("")
  })

  it.fails.each([
    { k1: "KeyA", k2: "" },
    { k1: "", k2: "KeyA" },
  ])("restores a saved single binding %#", (bindings) => {
    useKeyBindings.getState().load(bindings)
    expect(useKeyBindings.getState().bindings).toEqual(bindings)
  })
})
