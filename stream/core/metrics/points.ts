import type { StreamPoint, StreamRawEvent } from "../types"
import { getOrderedEvents } from "./ordered"

export function buildIntervals(events: StreamRawEvent[]): number[] {
  const ordered = getOrderedEvents(events)
  const intervals: number[] = []

  for (let i = 1; i < ordered.length; i++) {
    intervals.push(Math.max(0, ordered[i].timestamp - ordered[i - 1].timestamp))
  }

  return intervals
}

export function buildPointsFromEvents(events: StreamRawEvent[]): StreamPoint[] {
  const points: StreamPoint[] = []
  const ordered = getOrderedEvents(events)

  let lastEvent: StreamRawEvent | null = null
  let startTime = 0
  let count = 0
  let lastKey: string | null = null
  let isRepeatSequence = false

  for (const event of ordered) {
    count++

    if (!lastEvent) {
      lastEvent = event
      startTime = event.timestamp
      lastKey = event.key
      continue
    }

    const elapsed = Math.max((event.timestamp - startTime) / 1000, 0.001)
    const interval = Math.max(0, event.timestamp - lastEvent.timestamp)
    const tps = Math.max((count - 1) / elapsed, 0)
    const isRepeated = event.key === lastKey && !isRepeatSequence

    if (event.key === lastKey) {
      isRepeatSequence = true
    } else {
      isRepeatSequence = false
    }

    points.push({
      time: elapsed,
      bpm: tps * 15,
      interval,
      isRepeated,
      current: event,
      previous: lastEvent,
    })

    lastEvent = event
    lastKey = event.key
  }

  return points
}
