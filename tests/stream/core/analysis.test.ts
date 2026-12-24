import { afterEach, describe, expect, it, vi } from "vitest"
import { buildResult, calculateResultMetrics } from "@/stream/core/analysis"
import { createRun, pressKey, releaseKey } from "@/stream/core/engine"
import { isValidStreamResult } from "@/stream/core/validation"
import type { StreamResult } from "@/stream"

const baseResult = (overrides: Partial<StreamResult> = {}): StreamResult => ({
  id: "id",
  date: 1,
  mode: "clicks",
  limit: 4,
  duration: 1,
  bpm: 0,
  unstableRate: 0,
  events: [],
  ...overrides,
})

afterEach(() => vi.restoreAllMocks())

describe("stream analysis", () => {
  it("returns null when fewer than two events exist", () => {
    expect(buildResult(createRun("time", 10))).toBeNull()
  })

  it("builds results with event lists larger than the spread argument limit", () => {
    vi.spyOn(Date, "now").mockReturnValue(1700000000123)
    const run = createRun("clicks", 100_001)
    run.events = Array.from({ length: 100_001 }, (_, index) => ({
      timestamp: index,
      key: index % 2 === 0 ? "k1" : "k2",
      hold: 0,
    }))

    const result = buildResult(run)

    expect(result?.events).toHaveLength(100_001)
    expect(result?.events[0].timestamp).toBe(0)
    expect(result?.events[100_000].timestamp).toBe(100_000)
  })

  it("builds a rounded result from released events", () => {
    vi.spyOn(Date, "now").mockReturnValue(1700000000123)
    vi.spyOn(performance, "now").mockReturnValue(100)
    const first = pressKey(createRun("clicks", 4), { key: "k1", timestamp: 100 })
    const second = pressKey(first, { key: "k2", timestamp: 200 })
    const run = releaseKey(releaseKey(second, { key: "k1", timestamp: 110 }), {
      key: "k2",
      timestamp: 215,
    })
    const result = buildResult(run)
    expect(result).toMatchObject({
      duration: 0.12,
    })
    expect(result?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(BigInt(`0x${result?.id.replace(/-/g, "").slice(0, 12)}`)).toBe(1700000000123n)
    expect(result?.events).toHaveLength(2)
    expect(result).not.toHaveProperty("tapCount")
  })

  it("uses the latest event end for duration and stores the matching BPM", () => {
    let run = createRun("clicks", 4)
    run = pressKey(run, { key: "k1", timestamp: 100 })
    run = pressKey(run, { key: "k2", timestamp: 200 })
    run = releaseKey(run, { key: "k2", timestamp: 210 })
    run = releaseKey(run, { key: "k1", timestamp: 600 })

    const result = buildResult(run)

    expect(result).toMatchObject({ duration: 0.5, bpm: 150 })
    expect(isValidStreamResult(result)).toBe(true)
    expect(result && calculateResultMetrics(result).bpm).toBe(150)
  })

  it("limits event timestamps and holds to millisecond precision", () => {
    const first = pressKey(createRun("clicks", 4), {
      key: "k1",
      timestamp: 10.123456,
    })
    const second = pressKey(first, { key: "k2", timestamp: 106.923456 })
    const run = releaseKey(releaseKey(second, { key: "k1", timestamp: 10.223456 }), {
      key: "k2",
      timestamp: 107.123456,
    })

    expect(buildResult(run)?.events).toEqual([
      { timestamp: 0, key: "k1", hold: 0.1 },
      { timestamp: 96.8, key: "k2", hold: 0.2 },
    ])
  })

  it("stores key bindings in key order", () => {
    const first = pressKey(createRun("clicks", 4), { key: "k1", timestamp: 100 })
    const second = pressKey(first, { key: "k2", timestamp: 200 })
    const third = pressKey(second, { key: "k1", timestamp: 300 })
    const run = pressKey(third, { key: "k2", timestamp: 400 })

    expect(buildResult(run, { k1: "KeyA", k2: "KeyS" })?.keyBinds).toEqual(["KeyA", "KeyS"])
  })

  it("omits an unassigned second key binding", () => {
    const first = pressKey(createRun("clicks", 4), { key: "k1", timestamp: 100 })
    const second = pressKey(first, { key: "k2", timestamp: 200 })
    const third = pressKey(second, { key: "k1", timestamp: 300 })
    const run = pressKey(third, { key: "k2", timestamp: 400 })

    expect(buildResult(run, { k1: "KeyA", k2: "" })?.keyBinds).toEqual(["KeyA"])
  })

  it("compacts a second-only binding and treats its events as single taps", () => {
    const first = pressKey(createRun("clicks", 4), { key: "k1", timestamp: 100 })
    const second = pressKey(first, { key: "k2", timestamp: 200 })
    const third = pressKey(second, { key: "k1", timestamp: 300 })
    const run = pressKey(third, { key: "k2", timestamp: 400 })

    const result = buildResult(run, { k1: "", k2: "KeyA" })
    expect(result?.keyBinds).toEqual(["KeyA"])
    expect(result?.events.every((event) => event.key === "k1")).toBe(true)
  })

  it("uses existing result metrics and calculates missing ones", () => {
    const result = baseResult({
      bpm: undefined,
      unstableRate: undefined,
      events: [
        { timestamp: 0, key: "k1", hold: 1 },
        { timestamp: 100, key: "k2", hold: 1 },
      ],
    })
    expect(calculateResultMetrics(result)).toMatchObject({
      bpm: 150,
      unstableRate: 0,
    })
    expect(calculateResultMetrics({ ...result, bpm: 12, unstableRate: 3 })).toEqual({
      bpm: 12,
      unstableRate: 3,
      keyCounts: { k1: 1, k2: 1 },
    })
  })

  it("calculates missing metrics for out-of-order result events in input order", () => {
    const result = baseResult({
      bpm: undefined,
      unstableRate: undefined,
      events: [
        { timestamp: 0, key: "k1", hold: 0 },
        { timestamp: 100, key: "k2", hold: 0 },
        { timestamp: 50, key: "k1", hold: 0 },
        { timestamp: 200, key: "k2", hold: 0 },
      ],
    })

    expect(calculateResultMetrics(result)).toEqual({
      bpm: 180,
      unstableRate: expect.closeTo(Math.sqrt(35000 / 9) * 10),
      keyCounts: { k1: 2, k2: 2 },
    })
  })
})
