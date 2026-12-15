import type { StreamRawEvent } from "../core/types"
import { round } from "../core/metrics"

export type StoredStreamEvent = [delta: number, keyIndex: 0 | 1, hold: number]

export type StoredEvents = StoredStreamEvent[] | StreamRawEvent[]

export function isStoredEvents(value: unknown): value is StoredEvents {
  if (!Array.isArray(value)) return false
  if (value.length === 0) return true

  const isCompact = Array.isArray(value[0])

  return value.every((event) => {
    if (isCompact && Array.isArray(event)) {
      return (
        event.length === 3 &&
        typeof event[0] === "number" &&
        Number.isFinite(event[0]) &&
        event[0] >= 0 &&
        (event[1] === 0 || event[1] === 1) &&
        typeof event[2] === "number" &&
        Number.isFinite(event[2]) &&
        event[2] >= 0
      )
    }

    if (isCompact || Array.isArray(event)) return false
    if (!event || typeof event !== "object") return false
    const item = event as Partial<StreamRawEvent>
    return (
      typeof item.timestamp === "number" &&
      Number.isFinite(item.timestamp) &&
      item.timestamp >= 0 &&
      (item.key === "k1" || item.key === "k2") &&
      typeof item.hold === "number" &&
      Number.isFinite(item.hold) &&
      item.hold >= 0
    )
  })
}

export function encodeEvents(events: StreamRawEvent[]): StoredStreamEvent[] {
  const ordered = events.slice().sort((a, b) => a.timestamp - b.timestamp)
  const startTime = ordered[0]?.timestamp ?? 0
  let previousTimestamp = 0

  return ordered.map((event) => {
    const timestamp = round(Math.max(0, event.timestamp - startTime), 3)
    const delta = round(Math.max(0, timestamp - previousTimestamp), 3)
    previousTimestamp = timestamp
    return [delta, event.key === "k1" ? 0 : 1, round(event.hold, 3)]
  })
}

export function decodeEvents(events: StoredEvents): StreamRawEvent[] {
  const firstEvent = events[0]
  if (Array.isArray(firstEvent)) {
    let timestamp = 0
    return (events as StoredStreamEvent[]).map(([delta, keyIndex, hold]) => {
      timestamp = round(timestamp + delta, 3)
      return { timestamp, key: keyIndex === 0 ? "k1" : "k2", hold: round(hold, 3) }
    })
  }

  const ordered = (events as StreamRawEvent[]).slice().sort((a, b) => a.timestamp - b.timestamp)
  const startTime = ordered[0]?.timestamp ?? 0
  return ordered.map((event) => ({
    ...event,
    timestamp: round(Math.max(0, event.timestamp - startTime), 3),
    hold: round(event.hold, 3),
  }))
}
