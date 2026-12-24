import type { KeyCode, KeyCounts, RunState, StreamMode, KeyEvent, StreamRawEvent } from "./types"

export function emptyKeyCounts(): KeyCounts {
  return { k1: 0, k2: 0 }
}

export function createRunMetrics(): RunState["metrics"] {
  return {
    eventCount: 0,
    intervalCount: 0,
    intervalSum: 0,
    intervalSumSquares: 0,
    keyCounts: emptyKeyCounts(),
    lastEvent: null,
  }
}

export function addMetricEvent(
  metrics: RunState["metrics"],
  event: StreamRawEvent,
): RunState["metrics"] {
  const previous = metrics.lastEvent
  const interval = previous ? Math.max(0, event.timestamp - previous.timestamp) : null
  return {
    eventCount: metrics.eventCount + 1,
    intervalCount: metrics.intervalCount + (interval === null ? 0 : 1),
    intervalSum: metrics.intervalSum + (interval ?? 0),
    intervalSumSquares: metrics.intervalSumSquares + (interval === null ? 0 : interval ** 2),
    keyCounts: { ...metrics.keyCounts, [event.key]: metrics.keyCounts[event.key] + 1 },
    lastEvent: event,
  }
}

export function computeMetrics(events: StreamRawEvent[]): RunState["metrics"] {
  const metrics = createRunMetrics()

  for (const event of events) {
    const interval = metrics.lastEvent
      ? Math.max(0, event.timestamp - metrics.lastEvent.timestamp)
      : null
    metrics.eventCount++
    if (interval !== null) {
      metrics.intervalCount++
      metrics.intervalSum += interval
      metrics.intervalSumSquares += interval ** 2
    }
    metrics.keyCounts[event.key]++
    metrics.lastEvent = event
  }

  return metrics
}

export function heldCount(held: RunState["held"]): number {
  let count = 0
  for (const key in held) {
    if (held[key as KeyCode]) count++
  }
  return count
}

export function heldEvents(held: RunState["held"]): StreamRawEvent[] {
  const list: StreamRawEvent[] = []
  for (const key in held) {
    const event = held[key as KeyCode]
    if (event) list.push(event)
  }
  return list
}

export function createRun(mode: StreamMode, limit: number): RunState {
  return {
    running: true,
    acceptingInput: true,
    started: false,
    startedAtPerf: null,
    mode,
    limit,
    metrics: createRunMetrics(),
    held: {},
    events: [],
  }
}

export function pressKey(run: RunState, event: KeyEvent): RunState {
  if (!run.running || !run.acceptingInput) return run
  if (
    run.mode === "time" &&
    run.startedAtPerf !== null &&
    event.timestamp >= run.startedAtPerf + run.limit * 1000
  ) {
    return run
  }

  const key = event.key
  if (run.held[key]) return run

  const raw: StreamRawEvent = { timestamp: event.timestamp, key, hold: 0 }
  const updated: RunState = {
    ...run,
    held: { ...run.held, [key]: raw },
  }

  if (!run.started) {
    updated.started = true
    updated.startedAtPerf = event.timestamp
  }

  if (run.mode === "clicks" && run.events.length + heldCount(updated.held) >= run.limit) {
    updated.running = false
  }

  return updated
}

export function releaseKey(run: RunState, event: KeyEvent): RunState {
  const key = event.key
  const pressed = run.held[key]
  if (!pressed) return run

  const raw: StreamRawEvent = {
    ...pressed,
    hold: Math.max(0, event.timestamp - pressed.timestamp),
  }
  const { [key]: _removed, ...restHeld } = run.held

  // Press timestamps are normally released in order. Append in O(1) without
  // mutating the previous RunState snapshot; rebuild metrics for out-of-order releases.
  const lastEvent = run.events[run.events.length - 1]
  if (!lastEvent || raw.timestamp >= lastEvent.timestamp) {
    return {
      ...run,
      events: [...run.events, raw],
      metrics: addMetricEvent(run.metrics, raw),
      held: restHeld,
    }
  }

  // Stable upper-bound insertion preserves chronological order for equal times.
  let low = 0
  let high = run.events.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (run.events[middle].timestamp <= raw.timestamp) low = middle + 1
    else high = middle
  }

  const events = [...run.events]
  events.splice(low, 0, raw)
  const metrics = computeMetrics(events)

  return {
    ...run,
    events,
    metrics,
    held: restHeld,
  }
}

export function finalize(run: RunState): RunState {
  const heldList = heldEvents(run.held)
  const latestTimestamp = heldList.reduce(
    (latest, event) => Math.max(latest, event.timestamp),
    run.events.reduce(
      (latest, event) => Math.max(latest, event.timestamp),
      run.metrics.lastEvent?.timestamp ?? 0,
    ),
  )

  const remaining = heldList.map((event) => ({
    ...event,
    hold: Math.max(0, latestTimestamp - event.timestamp),
  }))
  const events = [...run.events, ...remaining].sort((a, b) => a.timestamp - b.timestamp)
  const metrics = computeMetrics(events)

  return { ...run, running: false, metrics, held: {}, events }
}
