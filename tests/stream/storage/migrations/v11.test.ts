import "fake-indexeddb/auto"
import { afterEach, describe, expect, it } from "vitest"
import { runMigrations } from "@/stream/storage/migrations"

const databaseName = "v11-migration-integration"

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function openDatabase(
  version: number,
  upgrade?: (database: IDBDatabase, transaction: IDBTransaction, oldVersion: number) => void,
) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, version)
    request.onupgradeneeded = (event) => {
      if (request.transaction) {
        upgrade?.(request.result, request.transaction, event.oldVersion)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error("Database open was blocked"))
  })
}

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(databaseName)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error("Database deletion was blocked"))
  })
})

describe("V11 IndexedDB migration", () => {
  it("keeps compact events and removes records outside the new format", async () => {
    const oldDatabase = await openDatabase(9, (database) => {
      const store = database.createObjectStore("streamResults", { keyPath: "id" })
      store.createIndex("date", "date")
      store.put({
        id: "valid-legacy",
        date: 1,
        events: [
          { timestamp: 100, key: "k1", hold: 25 },
          { timestamp: 110, key: "k2", hold: 40 },
        ],
      })
      store.put({ id: "invalid", date: 2, events: "not-events" })
    })
    oldDatabase.close()

    const upgraded = await openDatabase(11, (_database, transaction, oldVersion) => {
      runMigrations(transaction, oldVersion, 11)
    })

    const transaction = upgraded.transaction("streamResults", "readonly")
    const store = transaction.objectStore("streamResults")
    const records = await requestResult(store.getAll()) as Array<Record<string, unknown>>

    expect(records).toEqual([
      { date: 1, events: [[0, 0, 25], [10, 1, 40]] },
    ])
    expect(store.indexNames.contains("date")).toBe(true)
    expect(store.keyPath).toBeNull()
    upgraded.close()
  })
})
