export type StreamMode = "time" | "clicks"
export type KeyCode = "k1" | "k2"

export interface KeyEvent {
  code?: string
  timestamp: number
  key: KeyCode
}

export interface KeyBindings {
  k1: string
  k2: string
}

export type StreamRawEvent = {
  timestamp: number
  key: KeyCode
  hold: number
}

export type StreamPoint = {
  time: number
  bpm: number
  interval: number
  isRepeated: boolean
  current: StreamRawEvent
  previous: StreamRawEvent
}

export type KeyCounts = Record<KeyCode, number>

export type RunMetrics = {
  eventCount: number
  intervalCount: number
  intervalSum: number
  intervalSumSquares: number
  keyCounts: KeyCounts
  lastEvent: StreamRawEvent | null
}

export type StreamResult = {
  id: string
  date: number
  mode: StreamMode
  limit: number
  duration: number
  bpm?: number
  unstableRate?: number
  keyBinds?: [string, string?]
  shared?: boolean
  events: StreamRawEvent[]
}

export type RunState = {
  running: boolean
  acceptingInput: boolean
  started: boolean
  startedAtPerf: number | null
  mode: StreamMode
  limit: number
  events: StreamRawEvent[]
  held: Partial<Record<KeyCode, StreamRawEvent>>
  metrics: RunMetrics
}

export type StreamSnapshot = {
  running: boolean
  mode: StreamMode
  limit: number
  elapsed: number
  tapCount: number
  bpm: number
  unstableRate: number
}

export type { StreamMode as Mode }
