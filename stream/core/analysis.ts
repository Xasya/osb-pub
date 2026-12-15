import type { KeyBindings, RunState, StreamResult, KeyCounts } from "./types"
import { normalizeKeyBinds, normalizeSingleTapEvents } from "./keyBinds"
import { round } from "./metrics"
import { calculateBpmFromMetrics } from "./metrics/bpm"
import { calculateUnstableRateFromMetrics } from "./metrics/unstableRate"
import { createRunMetrics, addMetricEvent, heldEvents } from "./engine"
import { v7 as uuidV7 } from "uuid"

export function buildResult(run: RunState, keyBinds?: KeyBindings): StreamResult | null {
  const rawEvents = (run.events.length > 0 ? run.events : heldEvents(run.held))
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp)
  const firstTimestamp = rawEvents.length > 0
    ? Math.min(...rawEvents.map((event) => event.timestamp))
    : 0
  const resultKeyBinds = normalizeKeyBinds(keyBinds?.k1, keyBinds?.k2)
  const events = normalizeSingleTapEvents(
    rawEvents.map((event) => ({
      ...event,
      timestamp: round(Math.max(0, event.timestamp - firstTimestamp), 3),
      hold: round(event.hold, 3),
    })),
    resultKeyBinds,
  )
  if (events.length < 2) return null

  const duration = round(
    Math.max(
      events.reduce(
        (latestEnd, event) => Math.max(latestEnd, event.timestamp + event.hold),
        0,
      ) / 1000,
      0.001,
    ),
  )
  return {
    id: uuidV7(),
    date: Date.now(),
    mode: run.mode,
    limit: run.limit,
    duration,
    bpm: round(calculateBpmFromMetrics(run.metrics)),
    ...(resultKeyBinds ? { keyBinds: resultKeyBinds } : {}),
    events,
  }
}

export function calculateResultMetrics(result: StreamResult) {
  const metrics = result.events.reduce(
    (current, event) => addMetricEvent(current, event),
    createRunMetrics(),
  )
  return {
    bpm: result.bpm ?? round(calculateBpmFromMetrics(metrics)),
    unstableRate: result.unstableRate ?? round(calculateUnstableRateFromMetrics(metrics)),
    keyCounts: metrics.keyCounts,
  }
}

export type { KeyCounts }
