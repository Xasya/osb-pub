"use client"

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react"
import { useLocalStorageState } from "@/hooks/useLocalStorageState"
import type { KeyBindings } from "@/stream"

export interface Settings {
  sidebar: {
    visible: boolean
  }
  cursor: {
    visible: boolean
    size: number
  }
  keybinds: KeyBindings
  metronome: {
    bpm: number
    volume: number
    beatsPerMeasure: number
    subdivision: 1 | 2 | 3 | 4
    accentedBeats: number[]
  }
  stream: {
    mode: "time" | "clicks"
    limit: string
    presets: {
      time: number[]
      clicks: number[]
    }
  }
  charts: {
    sharedTooltip: boolean
    bpmMode: "regular" | "rolling"
  }
}

export const defaultSettings: Settings = {
  sidebar: {
    visible: true,
  },
  cursor: {
    visible: false,
    size: 18,
  },
  keybinds: {
    k1: "KeyZ",
    k2: "KeyX",
  },
  metronome: {
    bpm: 200,
    volume: 0.05,
    beatsPerMeasure: 4,
    subdivision: 1,
    accentedBeats: [],
  },
  stream: {
    mode: "time",
    limit: "10",
    presets: {
      time: [10, 30, 60],
      clicks: [16, 32, 64],
    },
  },
  charts: {
    sharedTooltip: true,
    bpmMode: "regular",
  },
}

export type SettingsUpdate = {
  sidebar?: Partial<Settings["sidebar"]>
  cursor?: Partial<Settings["cursor"]>
  keybinds?: Partial<Settings["keybinds"]>
  metronome?: Partial<Settings["metronome"]>
  stream?: Partial<Omit<Settings["stream"], "presets">> & {
    presets?: Partial<Settings["stream"]["presets"]>
  }
  charts?: Partial<Settings["charts"]>
}

interface SettingsContextType {
  settings: Settings
  updateSettings: (updates: SettingsUpdate) => void
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useLocalStorageState<Settings>("settings", defaultSettings)

  const updateSettings = useCallback((updates: SettingsUpdate) => {
    setSettings((prev) => ({
      ...prev,
      ...updates,
      sidebar: {
        ...defaultSettings.sidebar,
        ...prev.sidebar,
        ...updates.sidebar,
      },
      cursor: {
        ...prev.cursor,
        ...updates.cursor,
      },
      keybinds: {
        ...prev.keybinds,
        ...updates.keybinds,
      },
      metronome: {
        ...prev.metronome,
        ...updates.metronome,
      },
      stream: {
        ...prev.stream,
        ...updates.stream,
        presets: {
          ...prev.stream.presets,
          ...updates.stream?.presets,
        },
      },
      charts: {
        ...defaultSettings.charts,
        ...prev.charts,
        ...updates.charts,
      },
    }))
  }, [setSettings])

  const resolvedSettings = useMemo<Settings>(() => ({
    ...defaultSettings,
    ...settings,
    sidebar: { ...defaultSettings.sidebar, ...settings.sidebar },
    cursor: { ...defaultSettings.cursor, ...settings.cursor },
    keybinds: { ...defaultSettings.keybinds, ...settings.keybinds },
    metronome: { ...defaultSettings.metronome, ...settings.metronome },
    stream: {
      ...defaultSettings.stream,
      ...settings.stream,
      presets: {
        ...defaultSettings.stream.presets,
        ...settings.stream?.presets,
      },
    },
    charts: { ...defaultSettings.charts, ...settings.charts },
  }), [settings])

  const contextValue = useMemo(
    () => ({ settings: resolvedSettings, updateSettings }),
    [resolvedSettings, updateSettings],
  )

  return (
    <SettingsContext value={contextValue}>
      {children}
    </SettingsContext>
  )
}

export function useSettings() {
  const context = useContext(SettingsContext)
  if (!context) {
    throw new Error("useSettings must be used within SettingsProvider")
  }
  return context
}
