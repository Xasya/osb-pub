import { afterEach, describe, expect, it, vi } from "vitest"
import { computeMetrics, createRun, finalize, pressKey, releaseKey } from "@/stream/core/engine"
import type { RunState } from "@/stream/core/types"

afterEach(() => vi.restoreAllMocks())

function expectFinalizedMetricsToMatchEvents(run: RunState) {
  const keyCounts = run.events.reduce(
    (counts, event) => ({ ...counts, [event.key]: counts[event.key] + 1 }),
    { k1: 0, k2: 0 },
  )

  expect(run.running).toBe(false)
  expect(run.metrics.eventCount).toBe(run.events.length)
  expect(run.metrics.keyCounts).toEqual(keyCounts)
  expect(run.metrics.intervalCount).toBe(Math.max(run.events.length - 1, 0))
}

describe("stream engine", () => {
  it("computes metrics in one pass for sorted and out-of-order events", () => {
    const sortedEvents = [
      { timestamp: 10, key: "k1" as const, hold: 0 },
      { timestamp: 30, key: "k2" as const, hold: 0 },
      { timestamp: 80, key: "k1" as const, hold: 0 },
    ]
    expect(computeMetrics(sortedEvents)).toEqual({
      eventCount: 3,
      intervalCount: 2,
      intervalSum: 70,
      intervalSumSquares: 2900,
      keyCounts: { k1: 2, k2: 1 },
      lastEvent: sortedEvents[2],
    })

    const outOfOrderEvents = [
      { timestamp: 100, key: "k1" as const, hold: 0 },
      { timestamp: 150, key: "k2" as const, hold: 0 },
      { timestamp: 120, key: "k1" as const, hold: 0 },
      { timestamp: 200, key: "k2" as const, hold: 0 },
    ]
    expect(computeMetrics(outOfOrderEvents)).toEqual({
      eventCount: 4,
      intervalCount: 3,
      intervalSum: 130,
      intervalSumSquares: 8900,
      keyCounts: { k1: 2, k2: 2 },
      lastEvent: outOfOrderEvents[3],
    })
  })

  it("starts on first press and ignores duplicate held keys", () => {
    const run = createRun("time", 10)
    const pressed = pressKey(run, { key: "k1", timestamp: 100 })
    expect(pressed.startedAtPerf).toBe(100)
    expect(Object.keys(pressed.held)).toEqual(["k1"])
    expect(pressKey(pressed, { key: "k1", timestamp: 110 })).toBe(pressed)
  })

  it("does not accept presses at or after the time limit", () => {
    const run = pressKey(createRun("time", 1), { key: "k1", timestamp: 100 })
    expect(pressKey(run, { key: "k2", timestamp: 1100 })).toBe(run)
  })

  it("stops a click-limited run at the configured count", () => {
    const run = createRun("clicks", 1)
    expect(pressKey(run, { key: "k1", timestamp: 0 }).running).toBe(false)
  })

  it("records hold duration and ignores unknown releases", () => {
    const run = createRun("time", 10)
    const pressed = pressKey(run, { key: "k2", timestamp: 100 })
    expect(releaseKey(pressed, { key: "k1", timestamp: 200 })).toBe(pressed)
    const released = releaseKey(pressed, { key: "k2", timestamp: 80 })
    expect(released.events[0]).toEqual({ timestamp: 100, key: "k2", hold: 0 })
  })

  it("keeps events and live metrics chronological when keys are released out of order", () => {
    let run = createRun("time", 10)
    run = pressKey(run, { key: "k1", timestamp: 0 })
    run = pressKey(run, { key: "k2", timestamp: 50 })
    run = releaseKey(run, { key: "k2", timestamp: 100 })
    run = pressKey(run, { key: "k2", timestamp: 110 })
    run = releaseKey(run, { key: "k1", timestamp: 150 })
    run = releaseKey(run, { key: "k2", timestamp: 160 })

    expect(run.events.map(({ key, timestamp }) => [key, timestamp])).toEqual([
      ["k1", 0],
      ["k2", 50],
      ["k2", 110],
    ])
    expect(run.metrics.lastEvent).toEqual(run.events[2])
    expect(run.metrics.intervalSum).toBe(110)
    expect(run.metrics.intervalSumSquares).toBe(6100)
  })

  it("finalizes held keys using event timestamps and clears held state", () => {
    const run = pressKey(createRun("time", 10), { key: "k1", timestamp: 100 })
    const finalized = finalize(run)
    expect(finalized.running).toBe(false)
    expect(finalized.held).toEqual({})
    expect(finalized.events[0].hold).toBe(0)
    expect(finalized.metrics.keyCounts).toEqual({ k1: 1, k2: 0 })
  })

  it("keeps finalized metrics consistent with released and held events", () => {
    expectFinalizedMetricsToMatchEvents(finalize(createRun("time", 10)))

    let run = createRun("time", 10)
    run = pressKey(run, { key: "k1", timestamp: 100 })
    run = pressKey(run, { key: "k2", timestamp: 150 })
    run = releaseKey(run, { key: "k1", timestamp: 300 })

    const finalized = finalize(run)
    expect(finalized.held).toEqual({})
    expect(finalized.events).toHaveLength(2)
    expectFinalizedMetricsToMatchEvents(finalized)
  })
})
