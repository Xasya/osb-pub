import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/stream/storage/history", () => ({
  readHistoryOnScroll: vi.fn(),
  removeHistoryItem: vi.fn(),
  writeHistoryItem: vi.fn(),
}))
vi.mock("@/stream/storage/indexedDB", () => ({ clearStore: vi.fn() }))

import { readHistoryOnScroll, removeHistoryItem, writeHistoryItem } from "@/stream/storage/history"
import { clearStore } from "@/stream/storage/indexedDB"
import { useStreamStats } from "@/stream/store/useStreamStats"
import type { StreamResult } from "@/stream/core/types"

const result = (id: string): StreamResult => ({
  id, date: 1, mode: "time", limit: 10, duration: 1,
  events: [{ timestamp: 0, key: "k1", hold: 10 }, { timestamp: 100, key: "k2", hold: 10 }],
})

beforeEach(() => {
  vi.resetAllMocks()
  useStreamStats.setState({
    run: null, history: [], historyLoaded: false, historyHasMore: false,
    historyCursor: undefined, historyLoadingMore: false, historyTotal: null,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("history lifecycle", () => {
  it("loads the next page using the previous cursor", async () => {
    vi.mocked(readHistoryOnScroll)
      .mockResolvedValueOnce({ history: [result("a")], hasMore: true, nextCursor: { date: 123, key: "a" }, total: 2 })
      .mockResolvedValueOnce({ history: [result("b")], hasMore: false, nextCursor: { date: 100, key: "b" }, total: 2 })
    await useStreamStats.getState().loadHistory()
    await useStreamStats.getState().loadMoreHistory()
    expect(readHistoryOnScroll).toHaveBeenLastCalledWith(500, { date: 123, key: "a" }, 2)
    expect(useStreamStats.getState()).toMatchObject({
      history: [result("a"), result("b")], historyHasMore: false,
      historyLoadingMore: false, historyTotal: 2,
    })
  })

  it("marks initial loading complete when reading fails", async () => {
    vi.mocked(readHistoryOnScroll).mockRejectedValue(new Error("read failed"))
    await expect(useStreamStats.getState().loadHistory()).rejects.toThrow("read failed")
    expect(useStreamStats.getState()).toMatchObject({ historyLoaded: true, historyTotal: null })
  })

  it("allows retrying a failed next page without losing existing history", async () => {
    useStreamStats.setState({
      history: [result("a")], historyHasMore: true, historyCursor: { date: 123, key: "a" }, historyTotal: 2,
    })
    vi.mocked(readHistoryOnScroll).mockRejectedValue(new Error("read failed"))
    await expect(useStreamStats.getState().loadMoreHistory()).rejects.toThrow("read failed")
    expect(useStreamStats.getState()).toMatchObject({
      history: [result("a")], historyLoadingMore: false, historyHasMore: true, historyCursor: { date: 123, key: "a" },
    })
  })

  it("does not start another page request while loading", async () => {
    useStreamStats.setState({ historyHasMore: true, historyCursor: { date: 123, key: "a" }, historyLoadingMore: true })
    await useStreamStats.getState().loadMoreHistory()
    expect(readHistoryOnScroll).not.toHaveBeenCalled()
  })

  it("keeps history when deletion or clearing fails", async () => {
    useStreamStats.setState({ history: [result("a")], historyTotal: 1 })
    vi.mocked(removeHistoryItem).mockRejectedValue(new Error("delete failed"))
    vi.mocked(clearStore).mockRejectedValue(new Error("clear failed"))
    await expect(useStreamStats.getState().removeHistory("a")).rejects.toThrow("delete failed")
    await expect(useStreamStats.getState().clearHistory()).rejects.toThrow("clear failed")
    expect(useStreamStats.getState()).toMatchObject({ history: [result("a")], historyTotal: 1 })
  })

  it("does not add a shared result when persistence fails", async () => {
    vi.mocked(writeHistoryItem).mockRejectedValue(new Error("write failed"))
    await expect(useStreamStats.getState().addHistory(result("a"))).rejects.toThrow("write failed")
    expect(useStreamStats.getState().history).toEqual([])
  })
})
