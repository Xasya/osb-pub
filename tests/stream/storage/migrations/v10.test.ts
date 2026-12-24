import "fake-indexeddb/auto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { MigrationContext } from "@/stream/storage/migrations"
import { V10 } from "@/stream/storage/migrations/v10"

const databaseName = "v10-migration-integration"

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function openDatabase(version: number, upgrade?: (database: IDBDatabase, transaction: IDBTransaction) => void) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, version)
    request.onupgradeneeded = () => {
      if (request.transaction) upgrade?.(request.result, request.transaction)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error("Database open was blocked"))
  })
}

function migrationContext(transaction: IDBTransaction): MigrationContext {
  return {
    storeName: "streamResults",
    transaction,
    advance: vi.fn(),
    fail: vi.fn(),
    forEachRecord: (_version, visit, onDone) => {
      const store = transaction.objectStore("streamResults")
      const count = store.count()
      count.onsuccess = () => {
        if (count.result === 0) {
          onDone?.()
          return
        }
        const cursorRequest = store.openCursor()
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result
          if (!cursor) {
            onDone?.()
            return
          }
          visit(cursor)
          cursor.continue()
        }
      }
    },
  }
}

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error("Database deletion was blocked"))
  })
})

describe("V10 IndexedDB migration (fake-indexeddb implementation)", () => {
  it("recreates the object store and preserves records, keys, and the date index", async () => {
    const oldDatabase = await openDatabase(9, (database) => {
      const store = database.createObjectStore("streamResults", { keyPath: "id" })
      store.createIndex("date", "date")
      store.put({ id: "alpha", date: 100, tapCount: 4, events: [
        { timestamp: 100, key: "k1", hold: 3 },
        { timestamp: 110, key: "k2", hold: 2 },
      ] })
      store.put({ id: "beta", date: 200, tapCount: 2, events: [] })
    })
    oldDatabase.close()

    const upgraded = await openDatabase(10, (_database, transaction) => {
      V10.run(migrationContext(transaction))
    })

    expect(Array.from(upgraded.objectStoreNames)).toEqual(["streamResults"])
    const transaction = upgraded.transaction("streamResults", "readonly")
    const store = transaction.objectStore("streamResults")
    const records = await requestResult(store.getAll()) as Array<Record<string, unknown>>
    const keys = await requestResult(store.getAllKeys())

    expect(keys).toEqual(["alpha", "beta"])
    expect(records).toHaveLength(2)
    expect(records.every((record) => !("id" in record) && !("tapCount" in record))).toBe(true)
    expect(records.map((record) => record.date)).toEqual([100, 200])
    expect(records[0].events).toEqual([[0, 0, 3], [10, 1, 2]])
    expect(store.indexNames.contains("date")).toBe(true)
    expect(store.keyPath).toBeNull()
    expect(upgraded.objectStoreNames.contains("streamResults__v10")).toBe(false)
    upgraded.close()
  })

  it("recreates an empty legacy store without leaving a temporary store", async () => {
    const oldDatabase = await openDatabase(9, (database) => {
      const store = database.createObjectStore("streamResults", { keyPath: "id" })
      store.createIndex("date", "date")
    })
    oldDatabase.close()

    const upgraded = await openDatabase(10, (_database, transaction) => {
      V10.run(migrationContext(transaction))
    })

    expect(Array.from(upgraded.objectStoreNames)).toEqual(["streamResults"])
    const transaction = upgraded.transaction("streamResults", "readonly")
    expect(await requestResult(transaction.objectStore("streamResults").count())).toBe(0)
    expect(transaction.objectStore("streamResults").indexNames.contains("date")).toBe(true)
    upgraded.close()
  })
})
