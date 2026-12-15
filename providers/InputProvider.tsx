"use client"

import { useEffect } from "react"
import { useInputEngine, useKeyBindings } from "@/stream"
import { useStreamStats } from "@/stream"
import { useSettings } from "@/providers/settings-provider"

export function InputProvider({ children }: { children: React.ReactNode }) {
  const start = useInputEngine((s) => s.start)
  const stop = useInputEngine((s) => s.stop)
  const load = useKeyBindings((s) => s.load)
  const { settings } = useSettings()
  const loadHistory = useStreamStats((s) => s.loadHistory)

  useEffect(() => {
    load(settings.keybinds)
    loadHistory().catch(console.error)
    start()
    console.debug("InputProvider mounted")

    return () => stop()
  }, [load, loadHistory, settings.keybinds, start, stop])

  return children
}
