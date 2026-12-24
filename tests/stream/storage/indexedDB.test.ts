import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

let transaction: {
  oncomplete?: () => void
  onabort?: () => void
  onerror?: () => void
  error: Error | null
  objectStore: ReturnType<typeof vi.fn>
  abort: ReturnType<typeof vi.fn>
}
let request: { result: unknown; error: Error | null; onsuccess?: () => void; onerror?: () => void }
let count: { result: number; onsuccess?: () => void }
let store: Record<string, ReturnType<typeof vi.fn>>
let index: { openCursor: ReturnType<typeof vi.fn>; count: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.resetModules()
  request = { result: null, error: null }
  count = { result: 3 }
  index = { openCursor: vi.fn(() => request), count: vi.fn(() => count) }
  store = {
    index: vi.fn(() => index),
    get: vi.fn(() => request),
    put: vi.fn(() => request),
    delete: vi.fn(() => request),
    clear: vi.fn(() => request),
    openCursor: vi.fn(() => request),
  }
  transaction = {
    error: null,
    objectStore: vi.fn(() => store),
    abort: vi.fn(),
  }
  const database = { transaction: vi.fn(() => transaction) }
  vi.stubGlobal("indexedDB", {
    cmp: (a: string | number, b: string | number) => a < b ? -1 : a > b ? 1 : 0,
    open: vi.fn(() => {
      const open = { result: database, onsuccess: undefined as (() => void) | undefined }
      queueMicrotask(() => open.onsuccess?.())
      return open
    }),
  })
  vi.stubGlobal("IDBKeyRange", { upperBound: vi.fn(() => "exclusive-range") })
})

afterEach(() => vi.unstubAllGlobals())

describe("IndexedDB adapter", () => {
  it("opens the database once for concurrent calls", async () => {
    const { put } = await import("@/stream/storage/indexedDB")
    void put("streamResults", {}, "a")
    const result = put("streamResults", {}, "b")
    await vi.waitFor(() => expect(store.put).toHaveBeenCalledTimes(2))
    expect(indexedDB.open).toHaveBeenCalledOnce()
    transaction.oncomplete?.()
    await expect(result).resolves.toBeUndefined()
  })

  it("rejects writes when the transaction aborts", async () => {
    const { put } = await import("@/stream/storage/indexedDB")
    const result = put("streamResults", { date: 1 }, "a")
    await vi.waitFor(() => expect(store.put).toHaveBeenCalledWith({ date: 1 }, "a"))
    transaction.error = new Error("aborted")
    transaction.onabort?.()
    await expect(result).rejects.toThrow("aborted")
  })

  it("rejects a failed request", async () => {
    const { deleteItem } = await import("@/stream/storage/indexedDB")
    const result = deleteItem("streamResults", "a")
    await vi.waitFor(() => expect(store.delete).toHaveBeenCalledWith("a"))
    request.error = new Error("delete failed")
    request.onerror?.()
    await expect(result).rejects.toThrow("delete failed")
  })

  it("reads a descending page with an exclusive date boundary and detects more entries", async () => {
    const { getRecentEntryPage } = await import("@/stream/storage/indexedDB")
    const result = getRecentEntryPage("streamResults", "date", 2, 100)
    await vi.waitFor(() => expect(index.openCursor).toHaveBeenCalledWith("exclusive-range", "prev"))
    expect(IDBKeyRange.upperBound).toHaveBeenCalledWith(100, true)
    const advance = vi.fn()
    for (const key of ["a", "b", "c"]) {
      request.result = { primaryKey: key, value: { key }, continue: advance }
      request.onsuccess?.()
    }
    count.onsuccess?.()
    transaction.oncomplete?.()
    await expect(result).resolves.toEqual({
      entries: [{ key: "a", value: { key: "a" } }, { key: "b", value: { key: "b" } }],
      hasMore: true,
      total: 3,
    })
    expect(advance).toHaveBeenCalledTimes(2)
  })

  it("returns an empty page when the cursor is exhausted", async () => {
    const { getRecentEntryPage } = await import("@/stream/storage/indexedDB")
    const result = getRecentEntryPage("streamResults", "date", 2)
    await vi.waitFor(() => expect(index.openCursor).toHaveBeenCalledWith(undefined, "prev"))
    request.onsuccess?.()
    count.result = 0
    count.onsuccess?.()
    transaction.oncomplete?.()
    await expect(result).resolves.toEqual({ entries: [], hasMore: false, total: 0 })
  })

  it("skips only the boundary key among equal dates and reuses the total", async () => {
    const { getRecentEntryPage } = await import("@/stream/storage/indexedDB")
    const result = getRecentEntryPage("streamResults", "date", 2, { date: 100, key: "b" }, 3)
    await vi.waitFor(() => expect(index.openCursor).toHaveBeenCalledOnce())
    expect(IDBKeyRange.upperBound).toHaveBeenCalledWith(100)
    expect(index.count).not.toHaveBeenCalled()
    const jump = vi.fn()
    request.result = { key: 100, primaryKey: "c", continuePrimaryKey: jump }
    request.onsuccess?.()
    expect(jump).toHaveBeenCalledWith(100, "b")
    const advance = vi.fn()
    request.result = { key: 100, primaryKey: "b", continue: advance }
    request.onsuccess?.()
    request.result = { key: 100, primaryKey: "a", value: { date: 100 }, continue: advance }
    request.onsuccess?.()
    request.result = null
    request.onsuccess?.()
    transaction.oncomplete?.()
    await expect(result).resolves.toEqual({
      entries: [{ key: "a", value: { date: 100 } }], hasMore: false, total: 3,
    })
  })

  it("aborts replacement if a put throws synchronously", async () => {
    const { replaceStore } = await import("@/stream/storage/indexedDB")
    store.put.mockImplementation(() => { throw new Error("bad key") })
    const result = replaceStore("streamResults", [{ key: "a", value: {} }])
    await vi.waitFor(() => expect(transaction.abort).toHaveBeenCalledOnce())
    transaction.onabort?.()
    await expect(result).rejects.toThrow("bad key")
    expect(store.clear).toHaveBeenCalledOnce()
    expect(transaction.abort).toHaveBeenCalledOnce()
  })
})
