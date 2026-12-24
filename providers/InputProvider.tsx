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
  const { k1, k2 } = settings.keybinds
  const loadHistory = useStreamStats((s) => s.loadHistory)

  useEffect(() => {
    load({ k1, k2 })
  }, [load, k1, k2])

  useEffect(() => {
    loadHistory().catch(console.error)
    start()

    return () => stop()
  }, [loadHistory, start, stop])

  return children
}
