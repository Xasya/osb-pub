import { describe, expect, it, vi } from "vitest"

import {
  bindMigrationToasts,
  migrationProgress,
  runMigrations,
} from "@/stream/storage/migrations"

describe("IndexedDB migrations", () => {
  it("removes tapCount from existing stream results", () => {
    const records = [
      { id: "with-tap-count", tapCount: 4, events: [] },
      { id: "without-tap-count", events: [] },
    ]
    let index = 0
    const request = {
      result: null as IDBCursorWithValue | null,
      onsuccess: null as ((event: Event) => void) | null,
    }
    const countRequest = {
      result: records.length,
      onsuccess: null as ((event: Event) => void) | null,
    }
    const advance = () => {
      const record = records[index]
      request.result = record
        ? ({
            value: structuredClone(record),
            update: vi.fn((value: typeof record) => {
              records[index] = value
            }),
            continue: () => {
              index += 1
              advance()
            },
          } as unknown as IDBCursorWithValue)
        : null
      request.onsuccess?.(new Event("success"))
    }
    const store = {
      count: vi.fn(() => countRequest),
      openCursor: vi.fn(() => request),
    } as unknown as IDBObjectStore
    const listeners: Record<string, EventListener> = {}
    const transaction = {
      objectStore: vi.fn(() => store),
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        listeners[type] = listener
      }),
    } as unknown as IDBTransaction

    runMigrations(transaction, 7, 8)
    countRequest.onsuccess?.(new Event("success"))
    advance()
    listeners.complete?.(new Event("complete"))

    expect(transaction.objectStore).toHaveBeenCalledWith("streamResults")
    expect(store.openCursor).toHaveBeenCalledOnce()
    expect(records).toEqual([
      { id: "with-tap-count", events: [] },
      { id: "without-tap-count", events: [] },
    ])
  })

  it("converts existing stream events to delta tuples", () => {
    const records = [
      {
        id: "legacy",
        events: [
          { timestamp: 100, key: "k1", hold: 25 },
          { timestamp: 898, key: "k2", hold: 40 },
        ],
      },
      { id: "already-compact", events: [[0, 0, 1], [10, 1, 2]] },
    ]
    let index = 0
    const request = {
      result: null as IDBCursorWithValue | null,
      onsuccess: null as ((event: Event) => void) | null,
    }
    const countRequest = {
      result: records.length,
      onsuccess: null as ((event: Event) => void) | null,
    }
    const advance = () => {
      const record = records[index]
      request.result = record
        ? ({
            value: structuredClone(record),
            update: vi.fn((value: typeof record) => {
              records[index] = value
            }),
            continue: () => {
              index += 1
              advance()
            },
          } as unknown as IDBCursorWithValue)
        : null
      request.onsuccess?.(new Event("success"))
    }
    const store = { openCursor: vi.fn(() => request) } as unknown as IDBObjectStore
    const storeWithCount = Object.assign(store, { count: vi.fn(() => countRequest) })
    const listeners: Record<string, EventListener> = {}
    const transaction = {
      objectStore: vi.fn(() => storeWithCount),
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        listeners[type] = listener
      }),
    } as unknown as IDBTransaction

    runMigrations(transaction, 8, 9)
    countRequest.onsuccess?.(new Event("success"))
    advance()
    listeners.complete?.(new Event("complete"))

    expect(records).toEqual([
      { id: "legacy", events: [[0, 0, 25], [798, 1, 40]] },
      { id: "already-compact", events: [[0, 0, 1], [10, 1, 2]] },
    ])
  })


})
