import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { StreamResult } from "@/stream"
import { encodeEvents } from "@/stream/storage/eventEncoding"
import * as db from "@/stream/storage/indexedDB"

vi.mock("@/stream/storage/indexedDB", () => ({
  getAllEntries: vi.fn(),
  getRecentEntryPage: vi.fn(),
  put: vi.fn(),
  clearStore: vi.fn(),
  replaceStore: vi.fn(),
  deleteItem: vi.fn(),
}))

const getAllEntriesMock = db.getAllEntries as unknown as ReturnType<typeof vi.fn>

import {
  readHistory,
  removeHistoryItem,
  writeHistory,
  writeHistoryItem,
} from "@/stream/storage/history"

afterEach(() => vi.unstubAllGlobals())

const result = (id: string, date: number, timestamp = 100): StreamResult => ({
  id,
  date,
  mode: "clicks",
  limit: 3,
  duration: 1,
  bpm: 0,
  unstableRate: 0,
  events: [
    { timestamp, key: "k1", hold: 1 },
    { timestamp: timestamp + 100, key: "k2", hold: 1 },
  ],
})

const entry = (result: StreamResult) => {
  const { id, events, ...value } = result
  return { key: id, value: { ...value, events: encodeEvents(events) } }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal("window", {})
})

describe("history storage", () => {
  it("returns empty history server-side", async () => {
    vi.stubGlobal("window", undefined)
    expect(await readHistory()).toEqual([])
  })
  it("filters invalid records, normalizes events, and sorts newest first", async () => {
    getAllEntriesMock.mockResolvedValue([
      entry(result("old", 1)),
      { key: "invalid", value: {} },
      entry({ ...result("invalid-date", 3), date: Number.NaN }),
      entry({ ...result("invalid-metric", 3), bpm: Number.POSITIVE_INFINITY }),
      entry({ ...result("invalid-duration", 3), duration: 0.05 }),
      { key: "invalid-event", value: { ...entry(result("invalid-event", 4)).value, events: [[-1, 0, 1]] } },
      entry(result("new", 2, 500)),
    ])
    const history = await readHistory()
    expect(history.map((item) => item.id)).toEqual(["new", "old"])
    expect(history[0].events[0].timestamp).toBe(0)
  })
  it("decodes delta events from storage", async () => {
    const { id, ...value } = result("compact", 1)
    getAllEntriesMock.mockResolvedValue([
      { key: id, value: { ...value, events: [[0, 0, 25], [798, 1, 40]] } },
    ])
    expect((await readHistory())[0].events).toEqual([
      { timestamp: 0, key: "k1", hold: 25 },
      { timestamp: 798, key: "k2", hold: 40 },
    ])
  })
  it("rejects legacy object event arrays at runtime", async () => {
    const { id, ...value } = result("legacy-events", 1)
    getAllEntriesMock.mockResolvedValue([
      { key: id, value: { ...value, events: [
        { timestamp: 100, key: "k1", hold: 1 },
        { timestamp: 200, key: "k2", hold: 1 },
      ] } },
    ])
    expect(await readHistory()).toEqual([])
  })
  it("rounds event times and holds to milliseconds when storing", async () => {
    await writeHistoryItem({
      ...result("precision", 1),
      events: [
        { timestamp: 12.123456, key: "k1", hold: 3.987654 },
        { timestamp: 109.923456, key: "k2", hold: 1.234567 },
      ],
    })
    expect(db.put).toHaveBeenCalledWith(
      "streamResults",
      expect.objectContaining({ events: [[0, 0, 3.988], [97.8, 1, 1.235]] }),
      "precision",
    )
  })
  it("rejects invalid results before storing them", async () => {
    await expect(writeHistoryItem({ ...result("invalid-write", 1), unstableRate: Number.NaN }))
      .rejects.toThrow("Invalid stream result")
    expect(db.put).not.toHaveBeenCalled()
  })
  it("converts legacy object key bindings to the array format", async () => {
    const { key, value } = entry(result("legacy", 1))
    getAllEntriesMock.mockResolvedValue([
      { key, value: { ...value, keyBinds: { k1: "KeyA", k2: "KeyS" } } },
    ])
    expect((await readHistory())[0].keyBinds).toEqual(["KeyA", "KeyS"])
  })
  it("omits an empty second key binding when reading and writing", async () => {
    getAllEntriesMock.mockResolvedValue([
      entry({ ...result("empty-second", 1), keyBinds: ["KeyA", ""] }),
    ])
    expect((await readHistory())[0].keyBinds).toEqual(["KeyA"])

    await writeHistoryItem({ ...result("empty-second", 1), keyBinds: ["KeyA", ""] })
    expect(db.put).toHaveBeenLastCalledWith(
      "streamResults",
      expect.objectContaining({ keyBinds: ["KeyA"] }),
      "empty-second",
    )
  })
  it("reads a key binding stored without a second value", async () => {
    getAllEntriesMock.mockResolvedValue([
      entry({ ...result("single-binding", 1), keyBinds: ["KeyA"] }),
    ])
    expect((await readHistory())[0].keyBinds).toEqual(["KeyA"])
  })
  it("compacts a second-only key binding as a single tap", async () => {
    getAllEntriesMock.mockResolvedValue([
      entry({ ...result("empty-first", 1), keyBinds: ["", "KeyA"] }),
    ])
    const [normalized] = await readHistory()
    expect(normalized.keyBinds).toEqual(["KeyA"])
    expect(normalized.events.every((event) => event.key === "k1")).toBe(true)

    await writeHistoryItem({
      ...result("empty-first", 1),
      keyBinds: ["", "KeyA"],
    })
    expect(db.put).toHaveBeenLastCalledWith(
      "streamResults",
      expect.objectContaining({
        keyBinds: ["KeyA"],
        events: [[0, 0, 1], [100, 0, 1]],
      }),
      "empty-first",
    )
  })
  it("normalizes writes and supports replacement and item operations", async () => {
    await writeHistory([result("a", 1)])
    const putMock = db.put as unknown as ReturnType<typeof vi.fn>
    const replaceStoreMock = db.replaceStore as unknown as ReturnType<typeof vi.fn>

    expect(replaceStoreMock).toHaveBeenCalledWith(
      "streamResults",
      [
        {
          key: "a",
          value: expect.objectContaining({
            events: [[0, 0, 1], [100, 1, 1]],
          }),
        },
      ],
    )
    const [, replacementEntries] = replaceStoreMock.mock.calls[0]
    expect(replacementEntries[0].value).not.toHaveProperty("id")
    expect(replacementEntries[0].value).toHaveProperty("events", [[0, 0, 1], [100, 1, 1]])
    await writeHistoryItem(result("b", 2))
    await removeHistoryItem("b")
    expect(putMock).toHaveBeenCalledWith(
      "streamResults",
      expect.objectContaining({ events: [[0, 0, 1], [100, 1, 1]] }),
      "b",
    )
    expect(db.deleteItem).toHaveBeenCalledWith("streamResults", "b")
  })
})
