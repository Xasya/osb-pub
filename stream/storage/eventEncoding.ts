import type { StreamRawEvent } from "../core/types"
import { round } from "../core/metrics"

export type StoredStreamEvent = [delta: number, keyIndex: 0 | 1, hold: number]
export type StoredEvents = StoredStreamEvent[]

export function isStoredEvents(value: unknown): value is StoredEvents {
  return Array.isArray(value) && value.every((event) =>
    Array.isArray(event) &&
    event.length === 3 &&
    typeof event[0] === "number" && Number.isFinite(event[0]) && event[0] >= 0 &&
    (event[1] === 0 || event[1] === 1) &&
    typeof event[2] === "number" && Number.isFinite(event[2]) && event[2] >= 0
  )
}

export function encodeEvents(events: StreamRawEvent[]): StoredStreamEvent[] {
  const ordered = orderedEvents(events)
  const startTime = ordered[0]?.timestamp ?? 0
  let previousTimestamp = 0
  const encoded = new Array<StoredStreamEvent>(ordered.length)
  for (let i = 0; i < ordered.length; i++) {
    const event = ordered[i]
    const timestamp = round(Math.max(0, event.timestamp - startTime), 3)
    const delta = round(Math.max(0, timestamp - previousTimestamp), 3)
    previousTimestamp = timestamp
    encoded[i] = [delta, event.key === "k1" ? 0 : 1, round(event.hold, 3)]
  }
  return encoded
}

export function orderedEvents(events: StreamRawEvent[]): StreamRawEvent[] {
  return events.slice().sort((a, b) => a.timestamp - b.timestamp)
}

export function decodeEvents(events: StoredEvents): StreamRawEvent[] {
  let timestamp = 0
  return events.map(([delta, keyIndex, hold]) => {
    timestamp = round(timestamp + delta, 3)
    return { timestamp, key: keyIndex === 0 ? "k1" : "k2", hold: round(hold, 3) }
  })
}
