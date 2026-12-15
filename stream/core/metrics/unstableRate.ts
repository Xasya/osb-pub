import type { RunMetrics, StreamRawEvent } from "../types"
import { addMetricEvent, createRunMetrics } from "../engine"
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
  let metrics = createRunMetrics()

  for (const event of ordered) {
    metrics = addMetricEvent(metrics, event)
    if (metrics.intervalCount < 2) continue

    points.push({
      time: (event.timestamp - firstTimestamp) / 1000,
      unstableRate: calculateUnstableRateFromMetrics(metrics),
      intervalCount: metrics.intervalCount,
    })
  }

  return points
}
