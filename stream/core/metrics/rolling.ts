import type { StreamRawEvent } from "../types"
import { getOrderedEvents } from "./ordered"

export type RollingMetricPoint = {
  time: number
  bpm: number
  unstableRate: number
  intervalCount: number
}

export const ROLLING_WINDOW_SIZE = 20

export function buildRollingMetricsFromEvents(
  events: StreamRawEvent[],
  windowSize = ROLLING_WINDOW_SIZE,
): RollingMetricPoint[] {
  const ordered = getOrderedEvents(events)
  if (ordered.length < 3) return []

  const maxIntervals = Number.isFinite(windowSize)
    ? Math.max(2, Math.floor(windowSize))
    : ROLLING_WINDOW_SIZE
  const firstTimestamp = ordered[0].timestamp
  const intervals = new Float64Array(Math.min(maxIntervals, ordered.length - 1))
  const points: RollingMetricPoint[] = []
  let intervalSum = 0
  let intervalSumSquares = 0
  let intervalCount = 0
  let nextIntervalIndex = 0

  for (let index = 1; index < ordered.length; index++) {
    const interval = Math.max(0, ordered[index].timestamp - ordered[index - 1].timestamp)
    if (intervalCount === intervals.length) {
      const removed = intervals[nextIntervalIndex]
      intervalSum -= removed
      intervalSumSquares -= removed ** 2
    } else {
      intervalCount++
    }

    intervals[nextIntervalIndex] = interval
    nextIntervalIndex = (nextIntervalIndex + 1) % maxIntervals
    intervalSum += interval
    intervalSumSquares += interval ** 2

    if (intervalCount < 2) continue

    const average = intervalSum / intervalCount
    const variance = Math.max(intervalSumSquares / intervalCount - average ** 2, 0)

    points.push({
      time: (ordered[index].timestamp - firstTimestamp) / 1000,
      bpm: average > 0 ? 15000 / average : 0,
      unstableRate: Math.sqrt(variance) * 10,
      intervalCount,
    })
  }

  return points
}