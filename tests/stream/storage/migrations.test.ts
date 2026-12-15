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

  it("moves stream result ids out of stored values", () => {
    const records = [
      {
        id: "legacy",
        date: 1,
        tapCount: 4,
        events: [
          { timestamp: 100, key: "k1", hold: 25 },
          { timestamp: 898, key: "k2", hold: 40 },
        ],
      },
      { id: "compact", date: 2, events: [[0, 0, 1], [10, 1, 2]] },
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
            primaryKey: record.id,
            continue: () => {
              index += 1
              advance()
            },
          } as unknown as IDBCursorWithValue)
        : null
      request.onsuccess?.(new Event("success"))
    }
    const store = {
      keyPath: "id",
      count: vi.fn(() => countRequest),
      openCursor: vi.fn(() => request),
    } as unknown as IDBObjectStore
    const putRequests: Array<{ onsuccess: (() => void) | null }> = []
    const newStore = {
      createIndex: vi.fn(),
      put: vi.fn(() => {
        const putRequest = { onsuccess: null as (() => void) | null }
        putRequests.push(putRequest)
        return putRequest
      }),
    }
    const database = {
      deleteObjectStore: vi.fn(),
      createObjectStore: vi.fn(() => newStore),
    }
    const listeners: Record<string, EventListener> = {}
    const adapter = {
      progress: vi.fn(),
      success: vi.fn(),
      error: vi.fn(),
    }
    const unbind = bindMigrationToasts(adapter)
    const transaction = {
      objectStore: vi.fn(() => store),
      db: database,
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        listeners[type] = listener
      }),
    } as unknown as IDBTransaction

    runMigrations(transaction, 9, 10)
    countRequest.onsuccess?.(new Event("success"))
    advance()
    for (const putRequest of putRequests) putRequest.onsuccess?.()
    listeners.complete?.(new Event("complete"))

    expect(database.deleteObjectStore).toHaveBeenCalledWith("streamResults")
    expect(database.createObjectStore).toHaveBeenCalledWith("streamResults")
    expect(newStore.createIndex).toHaveBeenCalledWith("date", "date")
    expect(adapter.progress).toHaveBeenCalledWith(
      10,
      0,
      records.length,
    )
    expect(adapter.success).toHaveBeenCalledWith(10)
    expect(
      migrationProgress.getSnapshot().find((task) => task.version === 10),
    ).toMatchObject({
      status: "done",
      processed: records.length,
      total: records.length,
    })
    expect(newStore.put.mock.calls).toEqual([
      [
        { date: 1, events: [[0, 0, 25], [798, 1, 40]] },
        "legacy",
      ],
      [{ date: 2, events: [[0, 0, 1], [10, 1, 2]] }, "compact"],
    ])
    unbind()
  })

  it("recreates the store when migrating an empty result set", () => {
    const countRequest = {
      result: 0,
      onsuccess: null as ((event: Event) => void) | null,
    }
    const request = {
      result: null as IDBCursorWithValue | null,
      onsuccess: null as ((event: Event) => void) | null,
    }
    const store = {
      keyPath: "id",
      count: vi.fn(() => countRequest),
      openCursor: vi.fn(() => request),
    } as unknown as IDBObjectStore
    const database = {
      deleteObjectStore: vi.fn(),
      createObjectStore: vi.fn(() => ({ createIndex: vi.fn(), put: vi.fn() })),
    }
    const listeners: Record<string, EventListener> = {}
    const transaction = {
      objectStore: vi.fn(() => store),
      db: database,
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        listeners[type] = listener
      }),
    } as unknown as IDBTransaction

    runMigrations(transaction, 9, 10)
    countRequest.onsuccess?.(new Event("success"))

    expect(database.deleteObjectStore).toHaveBeenCalledWith("streamResults")
    expect(database.createObjectStore).toHaveBeenCalledWith("streamResults")
    expect(database.createObjectStore.mock.results[0].value.createIndex).toHaveBeenCalledWith(
      "date",
      "date",
    )
  })
})
