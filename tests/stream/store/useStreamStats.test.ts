import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/stream/storage/history", () => ({
  readHistory: vi.fn(),
  removeHistoryItem: vi.fn(),
  writeHistoryItem: vi.fn(),
}))
vi.mock("@/stream/storage/indexedDB", () => ({
  clearStore: vi.fn(),
}))

import { removeHistoryItem, writeHistoryItem } from "@/stream/storage/history"
import { useStreamStats } from "@/stream/store/useStreamStats"

const writeHistoryItemMock = writeHistoryItem as ReturnType<typeof vi.fn>
const removeHistoryItemMock = removeHistoryItem as ReturnType<typeof vi.fn>
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window")
let autoStopCallback: (() => void) | undefined
const windowStub = {
  setInterval: vi.fn(() => 1),
  clearInterval: vi.fn(),
  setTimeout: vi.fn((callback: () => void) => {
    autoStopCallback = callback
    return 2
  }),
  clearTimeout: vi.fn(),
}

beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: windowStub,
  })
  useStreamStats.setState({
    run: null,
    chartEvents: [],
    live: {
      running: false,
      mode: "time",
      limit: 10,
      elapsed: 0,
      tapCount: 0,
      bpm: 0,
      unstableRate: 0,
    },
    history: [],
    historyTotal: null,
  })
  writeHistoryItemMock.mockReset()
  removeHistoryItemMock.mockReset()
  autoStopCallback = undefined
})

afterEach(async () => {
  const run = useStreamStats.getState().run
  if (run) {
    writeHistoryItemMock.mockResolvedValue(undefined)
    await useStreamStats.getState().stop()
  }
  vi.restoreAllMocks()
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow)
  else Reflect.deleteProperty(globalThis, "window")
})

describe("stream stats lifecycle", () => {
  it("decrements the total history count when a listed result is removed", async () => {
    const result = (id: string) => ({
      id,
      date: 1,
      mode: "time" as const,
      limit: 10,
      duration: 10,
      events: [],
    })
    useStreamStats.setState({
      history: [result("first"), result("second")],
      historyTotal: 12,
    })

    await useStreamStats.getState().removeHistory("first")

    expect(removeHistoryItemMock).toHaveBeenCalledWith("first")
    expect(useStreamStats.getState().history).toHaveLength(1)
    expect(useStreamStats.getState().historyTotal).toBe(11)
  })

  it("does not decrement the total history count for an unlisted result", async () => {
    useStreamStats.setState({ historyTotal: 12 })

    await useStreamStats.getState().removeHistory("shared-result")

    expect(useStreamStats.getState().historyTotal).toBe(12)
  })

  it("waits for held keys to release after the time limit and ignores later presses", async () => {
    writeHistoryItemMock.mockResolvedValue(undefined)
    const stats = useStreamStats.getState()
    stats.start("time", 1)
    stats.recordKeyPress({ key: "k1", timestamp: 100 })
    stats.recordKeyRelease({ key: "k1", timestamp: 125 })
    useStreamStats.getState().recordKeyPress({ key: "k2", timestamp: 1023.7 })

    expect(autoStopCallback).toBeDefined()
    autoStopCallback?.()
    expect(useStreamStats.getState().run?.acceptingInput).toBe(false)

    useStreamStats.getState().recordKeyPress({ key: "k1", timestamp: 1100 })
    expect(useStreamStats.getState().run?.held).toEqual({
      k2: { timestamp: 1023.7, key: "k2", hold: 0 },
    })
    expect(useStreamStats.getState().run).not.toBeNull()

    useStreamStats.getState().recordKeyRelease({ key: "k2", timestamp: 1176.3 })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(useStreamStats.getState().run).toBeNull()

    expect(writeHistoryItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        events: [
          { timestamp: 0, key: "k1", hold: 25 },
          { timestamp: 923.7, key: "k2", hold: 152.6 },
        ],
      }),
    )
  })

  it("clears the stopped run before persistence and preserves a newer run", async () => {
    let resolveWrite!: (result?: void) => void
    writeHistoryItemMock.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveWrite = resolve
      }),
    )

    const stats = useStreamStats.getState()
    stats.start("time", 10)
    stats.recordKeyPress({ key: "k1", timestamp: 100 })
    stats.recordKeyPress({ key: "k2", timestamp: 100 })

    const completion = useStreamStats.getState().stop()
    expect(useStreamStats.getState().run).toBeNull()

    useStreamStats.getState().start("time", 10)
    const nextRun = useStreamStats.getState().run
    resolveWrite()
    await completion

    expect(useStreamStats.getState().run).toBe(nextRun)
    expect(useStreamStats.getState().chartEvents).toEqual([])
    expect(writeHistoryItemMock).toHaveBeenCalledTimes(1)
  })

  it("keeps the stopped score BPM consistent with its stored result", async () => {
    vi.spyOn(performance, "now").mockReturnValue(300)
    writeHistoryItemMock.mockResolvedValue(undefined)

    const stats = useStreamStats.getState()
    stats.start("time", 10)
    stats.recordKeyPress({ key: "k1", timestamp: 100 })
    stats.recordKeyPress({ key: "k2", timestamp: 200 })
    stats.recordKeyRelease({ key: "k1", timestamp: 101 })
    stats.recordKeyRelease({ key: "k2", timestamp: 210 })
    await useStreamStats.getState().stop()

    const [storedResult] = writeHistoryItemMock.mock.calls[0]
    expect(useStreamStats.getState().live.bpm).toBe(storedResult.bpm)
  })
})
