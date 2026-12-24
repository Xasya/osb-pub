import { toast } from "sonner"
import { bindMigrationToasts, runMigrations } from "./migrations"

const DB_NAME = "osu"
const DB_VERSION = 11
let dbPromise: Promise<IDBDatabase> | null = null

function resolveOnTransactionComplete<T>(
  transaction: IDBTransaction,
  resolve: (value: T) => void,
  reject: (reason?: unknown) => void,
  result: () => T,
): void {
  transaction.oncomplete = () => resolve(result())
  transaction.onerror = () =>
    reject(transaction.error ?? new Error("IndexedDB transaction failed"))
  transaction.onabort = () =>
    reject(transaction.error ?? new Error("IndexedDB transaction aborted"))
}

function initDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise

  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const unbind = bindMigrationToasts({
      progress: (version) => {
        toast.loading(`Migration to v${version}`, {
          id: `migration-${version}`,
          duration: Infinity,
        })
      },
      success: (version) => {
        toast.success(`Successful migration to v${version}`, {
          id: `migration-${version}`,
          description: undefined,
          duration: 5000,
        })
      },
      error: (version, message) => {
        toast.error(`Error migration to v${version}`, {
          id: `migration-${version}`,
          description: message || undefined,
          duration: 5000,
        })
      },
    })
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onerror = () => {
        unbind()
        reject(request.error ?? new Error("IndexedDB open failed"))
      }
      request.onblocked = () => {
        toast.warning("Database upgrade is waiting for another tab to close")
      }
      request.onsuccess = () => {
        const database = request.result
        const invalidate = () => {
          if (dbPromise === opening) dbPromise = null
        }
        database.onversionchange = () => {
          database.close()
          invalidate()
        }
        database.onclose = invalidate
        unbind()
        resolve(database)
      }
      request.onupgradeneeded = (event) => {
        const database = request.result
        const transaction = request.transaction
        if (!transaction) throw new Error("Missing IndexedDB upgrade transaction")
        const store = database.objectStoreNames.contains("streamResults")
          ? transaction.objectStore("streamResults")
          : database.createObjectStore("streamResults")
        if (!store.indexNames.contains("date")) store.createIndex("date", "date")
        runMigrations(transaction, event.oldVersion, event.newVersion ?? DB_VERSION)
      }
    } catch (error) {
      unbind()
      reject(error)
    }
  })
  dbPromise = opening
  void opening.catch(() => {
    if (dbPromise === opening) dbPromise = null
  })
  return opening
}

export async function getAllEntries<T>(
  storeName: string,
): Promise<Array<{ key: IDBValidKey; value: T }>> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly")
    const entries: Array<{ key: IDBValidKey; value: T }> = []
    resolveOnTransactionComplete(transaction, resolve, reject, () => entries)
    const request = transaction.objectStore(storeName).openCursor()
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      entries.push({ key: cursor.primaryKey, value: cursor.value as T })
      cursor.continue()
    }
  })
}

export type EntryPageCursor = { date: IDBValidKey; key: IDBValidKey }

export async function getRecentEntryPage<T>(
  storeName: string,
  indexName: string,
  limit: number,
  before?: IDBValidKey | EntryPageCursor,
  cachedTotal?: number,
): Promise<{ entries: Array<{ key: IDBValidKey; value: T }>; hasMore: boolean; total: number }> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly")
    const entries: Array<{ key: IDBValidKey; value: T }> = []
    let hasMore = false
    let total = cachedTotal ?? 0
    resolveOnTransactionComplete(transaction, resolve, reject, () => ({ entries, hasMore, total }))
    const index = transaction.objectStore(storeName).index(indexName)
    const boundary = before !== undefined && typeof before === "object" &&
      !Array.isArray(before) && !(before instanceof Date) && !(before instanceof ArrayBuffer) &&
      !ArrayBuffer.isView(before) ? before as EntryPageCursor : undefined
    const range = before === undefined ? undefined
      : boundary ? IDBKeyRange.upperBound(boundary.date)
      : IDBKeyRange.upperBound(before as IDBValidKey, true)
    const request = index.openCursor(range, "prev")
    if (cachedTotal === undefined) {
      const countRequest = index.count()
      countRequest.onsuccess = () => { total = countRequest.result }
      countRequest.onerror = () => reject(countRequest.error)
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      if (boundary && indexedDB.cmp(cursor.key, boundary.date) === 0 &&
          indexedDB.cmp(cursor.primaryKey, boundary.key) >= 0) {
        if (indexedDB.cmp(cursor.primaryKey, boundary.key) > 0) {
          cursor.continuePrimaryKey(boundary.date, boundary.key)
        } else cursor.continue()
        return
      }
      if (entries.length === limit) {
        hasMore = true
        return
      }
      entries.push({ key: cursor.primaryKey, value: cursor.value as T })
      cursor.continue()
    }
  })
}

export async function clearStore(storeName: string): Promise<void> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite", { durability: "relaxed" })
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const request = transaction.objectStore(storeName).clear()
    request.onerror = () => reject(request.error)
  })
}

export async function put<T>(
  storeName: string,
  value: T,
  key?: IDBValidKey,
): Promise<void> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite", { durability: "relaxed" })
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const store = transaction.objectStore(storeName)
    const request = key === undefined ? store.put(value) : store.put(value, key)
    request.onerror = () => reject(request.error)
  })
}

export async function replaceStore<T>(
  storeName: string,
  entries: Array<{ key: IDBValidKey; value: T }>,
): Promise<void> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite", { durability: "relaxed" })
    let failure: unknown
    resolveOnTransactionComplete(transaction, resolve, (error) => reject(failure ?? error), () => undefined)
    const store = transaction.objectStore(storeName)
    try {
      store.clear()
      for (const entry of entries) store.put(entry.value, entry.key)
    } catch (error) {
      failure = error
      try { transaction.abort() } catch { reject(error) }
    }
  })
}

export async function deleteItem(storeName: string, key: IDBValidKey): Promise<void> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite", { durability: "relaxed" })
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const request = transaction.objectStore(storeName).delete(key)
    request.onerror = () => reject(request.error)
  })
}
