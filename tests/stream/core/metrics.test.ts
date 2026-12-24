import { describe, expect, it } from "vitest"
import {
  addMetricEvent,
  buildUnstableRatePointsFromEvents,
  calculateUnstableRateFromMetrics,
  createRunMetrics,
  calculateBpmFromMetrics,
  buildIntervals,
  buildPointsFromEvents,
  buildRollingMetricsFromEvents,
} from "@/stream/core/metrics"
import type { StreamRawEvent, StreamResult } from "@/stream"

const event = (timestamp: number, key: "k1" | "k2" = "k1", hold = 10): StreamRawEvent => ({
  timestamp,
  key,
  hold,
})

describe("metrics", () => {
  it("accumulates counts and interval aggregates", () => {
    const metrics = [event(100, "k1"), event(150, "k2"), event(230, "k1")].reduce(
      addMetricEvent,
      createRunMetrics(),
    )
    expect(metrics.keyCounts).toEqual({ k1: 2, k2: 1 })
    expect(metrics.eventCount).toBe(3)
    expect(metrics.intervalCount).toBe(2)
    expect(metrics.intervalSum).toBe(130)
    expect(metrics.intervalSumSquares).toBe(8900)
    expect(calculateUnstableRateFromMetrics(metrics)).toBeCloseTo(Math.sqrt(225) * 10)
  })

  it("calculates BPM safely for empty and active runs", () => {
    expect(calculateBpmFromMetrics(createRunMetrics())).toBe(0)
    const twoEvents = [event(0), event(100)].reduce(addMetricEvent, createRunMetrics())
    expect(calculateBpmFromMetrics(twoEvents)).toBe(150)

    const metrics = [event(0), event(100), event(200)].reduce(addMetricEvent, createRunMetrics())
    expect(calculateBpmFromMetrics(metrics)).toBe(150)
  })

  it("builds intervals and points without mutating input", () => {
    const events = [event(0, "k1"), event(100, "k1"), event(250, "k2"), event(400, "k2")]
    const original = structuredClone(events)
    const metrics = events.reduce(addMetricEvent, createRunMetrics())
    expect(buildIntervals(events)).toEqual([100, 150, 150])
    expect(metrics.eventCount).toBe(4)
    expect(metrics.intervalCount).toBe(3)
    expect(metrics.intervalSum).toBe(400)
    expect(events).toEqual(original)
  })

  it("marks the start of each repeated-key sequence in chart points", () => {
    const points = buildPointsFromEvents([
      event(0, "k1"),
      event(100, "k1"),
      event(200, "k1"),
      event(250, "k2"),
      event(300, "k2"),
    ])

    expect(points.map(({ isRepeated }) => isRepeated)).toEqual([true, false, false, true])
  })

  it("returns zero unstable rate with fewer than two intervals", () => {
    expect(
      calculateUnstableRateFromMetrics(
        [event(0), event(100)].reduce(addMetricEvent, createRunMetrics()),
      ),
    ).toBe(0)
  })

  it("builds rolling BPM and unstable rate from the latest intervals", () => {
    const events = [event(0), event(100), event(200), event(350)]

    const rolling = buildRollingMetricsFromEvents(events)
    expect(rolling[0]).toEqual({ time: 0.2, bpm: 150, unstableRate: 0, intervalCount: 2 })
    expect(rolling[1].time).toBe(0.35)
    expect(rolling[1].bpm).toBeCloseTo(128.57, 2)
    expect(rolling[1].unstableRate).toBeCloseTo(235.7, 1)
    expect(buildRollingMetricsFromEvents(events, 2)).toEqual([
      { time: 0.2, bpm: 150, unstableRate: 0, intervalCount: 2 },
      { time: 0.35, bpm: 120, unstableRate: 250, intervalCount: 2 },
    ])
  })

  it("keeps a finite rolling window as intervals continue to arrive", () => {
    const rolling = buildRollingMetricsFromEvents(
      [event(0), event(100), event(200), event(350), event(400)],
      2,
    )

    expect(rolling).toEqual([
      { time: 0.2, bpm: 150, unstableRate: 0, intervalCount: 2 },
      { time: 0.35, bpm: 120, unstableRate: 250, intervalCount: 2 },
      { time: 0.4, bpm: 150, unstableRate: 500, intervalCount: 2 },
    ])
  })

  it("builds cumulative unstable-rate points as intervals accumulate", () => {
    const events = [event(0), event(100), event(200), event(350)]

    const points = buildUnstableRatePointsFromEvents(events)
    expect(points).toHaveLength(2)
    expect(points[0]).toEqual({ time: 0.2, unstableRate: 0, intervalCount: 2 })
    expect(points[1]).toMatchObject({ time: 0.35, intervalCount: 3 })
    expect(points[1].unstableRate).toBeCloseTo(235.7, 1)
  })

  it("orders out-of-order events before building cumulative and rolling metrics", () => {
    const events = [event(0), event(200), event(100), event(350)]

    expect(buildUnstableRatePointsFromEvents(events)).toEqual(
      buildUnstableRatePointsFromEvents([event(0), event(100), event(200), event(350)]),
    )
    expect(buildRollingMetricsFromEvents(events, 2)).toEqual(
      buildRollingMetricsFromEvents([event(0), event(100), event(200), event(350)], 2),
    )
  })
})
