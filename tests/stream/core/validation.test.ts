import { describe, expect, it } from "vitest"
import { isValidStreamResult } from "@/stream/core/validation"

const valid = {
  id: "result", date: 1, mode: "time", limit: 1, duration: 1,
  events: [
    { timestamp: 0, key: "k1", hold: 10 },
    { timestamp: 100, key: "k2", hold: 20 },
  ],
}

describe("stream result validation", () => {
  it("accepts a valid result and optional metrics", () => {
    expect(isValidStreamResult({ ...valid, bpm: 150, unstableRate: 0, shared: true })).toBe(true)
  })

  it.each([
    null, [], {}, { ...valid, id: " " }, { ...valid, date: NaN },
    { ...valid, limit: 0 }, { ...valid, duration: Infinity },
    { ...valid, mode: "other" }, { ...valid, bpm: -1 },
    { ...valid, unstableRate: NaN }, { ...valid, shared: "yes" },
    { ...valid, keyBinds: [] }, { ...valid, keyBinds: ["KeyA"] },
    { ...valid, events: [] },
    { ...valid, mode: "clicks", limit: 1 },
    { ...valid, duration: 0.05 },
    { ...valid, events: [...valid.events].reverse() },
    { ...valid, events: [valid.events[0], { timestamp: 1001, key: "k2", hold: 0 }] },
    { ...valid, events: [valid.events[0], { timestamp: 100, key: "other", hold: 0 }] },
    { ...valid, events: [valid.events[0], { timestamp: 100, key: "k2", hold: -1 }] },
  ])("rejects an invalid result %#", (value) => {
    expect(isValidStreamResult(value)).toBe(false)
  })

  it("allows an event at the time boundary and the duration tolerance", () => {
    expect(isValidStreamResult({
      ...valid, events: [valid.events[0], { timestamp: 1000, key: "k2", hold: 10 }],
    })).toBe(true)
  })
})
