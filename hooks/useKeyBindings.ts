import { create } from "zustand"
import type { KeyBindings } from "@/stream"

const DEFAULT_KEYBINDINGS: KeyBindings = {
  k1: "KeyZ",
  k2: "KeyX",
}

interface KeyBindingsState {
  bindings: KeyBindings
  updateBinding: (key: "k1" | "k2", event: KeyboardEvent) => string | undefined
  load: (bindings?: KeyBindings) => void
}

export const useKeyBindings = create<KeyBindingsState>((set, get) => ({
  bindings: DEFAULT_KEYBINDINGS,

  load: (bindings = DEFAULT_KEYBINDINGS) => {
    if (bindings?.k1 && bindings?.k2) {
      set({ bindings })
    }
  },

  updateBinding: (key, event) => {
    const code = event.code

    if (
      code === "Escape" ||
      code === "Enter" ||
      code === "Space" ||
      code === "Backspace" ||
      code === "Tab" ||
      code === "CapsLock"
    )
      return

    const current = get().bindings
    let updated: KeyBindings = { ...current }

    if (code === current.k1 && key === "k2") {
      updated.k1 = "" as any
    }

    if (code === current.k2 && key === "k1") {
      updated.k2 = "" as any
    }

    updated[key] = code

    set({ bindings: updated })

    return code
  }
}))
