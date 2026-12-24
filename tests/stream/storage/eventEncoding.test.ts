import { describe, expect, it } from "vitest"
import { decodeEvents, encodeEvents, isStoredEvents, orderedEvents } from "@/stream/storage/eventEncoding"

describe("stored event encoding", () => {
  it("sorts and normalizes timestamps into deltas without mutating input", () => {
    const events = [
      { timestamp: 300, key: "k2" as const, hold: 4.12345 },
      { timestamp: 100, key: "k1" as const, hold: 5 },
      { timestamp: 150, key: "k2" as const, hold: 6 },
    ]
    const original = structuredClone(events)
    const encoded = encodeEvents(events)
    expect(encoded).toEqual([[0, 0, 5], [50, 1, 6], [150, 1, 4.123]])
    expect(events).toEqual(original)
    expect(decodeEvents(encoded)).toEqual([
      { timestamp: 0, key: "k1", hold: 5 },
      { timestamp: 50, key: "k2", hold: 6 },
      { timestamp: 200, key: "k2", hold: 4.123 },
    ])
  })

  it("handles empty compact arrays", () => {
    expect(isStoredEvents([])).toBe(true)
    expect(encodeEvents([])).toEqual([])
    expect(decodeEvents([])).toEqual([])
  })

  it.each([
    null, {}, [[0, 2, 1]], [[-1, 0, 1]], [[0, 0, Infinity]], [[0, 0]],
    [{ timestamp: 0, key: "k1", hold: 1 }],
    [[0, 0, 1], { timestamp: 1, key: "k1", hold: 1 }],
    [{ timestamp: 0, key: "k1", hold: 1 }, [1, 0, 1]],
  ])("rejects malformed or mixed event arrays %#", (value) => {
    expect(isStoredEvents(value)).toBe(false)
  })

  it("validates compact tuples before decoding", () => {
    const compact: Parameters<typeof decodeEvents>[0] = [[0, 0, 1], [10, 1, 2]]
    expect(isStoredEvents(compact)).toBe(true)
    expect(decodeEvents(compact)).toEqual([
      { timestamp: 0, key: "k1", hold: 1 },
      { timestamp: 10, key: "k2", hold: 2 },
    ])
    expect(isStoredEvents([[0, 0, 1], [1, 2, 1]])).toBe(false)
  })

  it("always returns a new array from orderedEvents", () => {
    const events = [
      { timestamp: 1, key: "k1" as const, hold: 1 },
      { timestamp: 2, key: "k2" as const, hold: 1 },
    ]
    const ordered = orderedEvents(events)
    expect(ordered).toEqual(events)
    expect(ordered).not.toBe(events)
    ordered.reverse()
    expect(events.map((event) => event.timestamp)).toEqual([1, 2])
  })
})
