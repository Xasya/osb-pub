import type { RunMetrics, StreamRawEvent } from "../types"
import { getOrderedEvents } from "./ordered"

export function calculateUnstableRateFromMetrics(metrics: RunMetrics): number {
  if (metrics.intervalCount < 2) return 0
  const average = metrics.intervalSum / metrics.intervalCount
  const variance = metrics.intervalSumSquares / metrics.intervalCount - average ** 2
  return Math.sqrt(Math.max(variance, 0)) * 10
}

export type UnstableRatePoint = {
  time: number
  unstableRate: number
  intervalCount: number
}

export function buildUnstableRatePointsFromEvents(events: StreamRawEvent[]): UnstableRatePoint[] {
  const ordered = getOrderedEvents(events)
  if (ordered.length < 3) return []

  const firstTimestamp = ordered[0].timestamp
  const points: UnstableRatePoint[] = []
  let intervalCount = 0
  let intervalSum = 0
  let intervalSumSquares = 0

  for (let index = 0; index < ordered.length; index++) {
    const event = ordered[index]
    if (index > 0) {
      const interval = Math.max(0, event.timestamp - ordered[index - 1].timestamp)
      intervalCount++
      intervalSum += interval
      intervalSumSquares += interval ** 2
    }

    if (intervalCount < 2) continue

    const average = intervalSum / intervalCount
    const variance = intervalSumSquares / intervalCount - average ** 2

    points.push({
      time: (event.timestamp - firstTimestamp) / 1000,
      unstableRate: Math.sqrt(Math.max(variance, 0)) * 10,
      intervalCount,
    })
  }

  return points
}
