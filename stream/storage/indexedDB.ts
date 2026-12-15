import { runMigrations } from "./migrations"
import { toast } from "sonner"
import { bindMigrationToasts } from "./migrations"

const DB_NAME = "osu"
const DB_VERSION = 11

interface StoreConfig {
  name: string
  keyPath?: string
  autoIncrement?: boolean
}

const stores: StoreConfig[] = [{ name: "streamResults" }]

let db: IDBDatabase | null = null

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

async function initDB(): Promise<IDBDatabase> {
  if (db) return db

  return new Promise((resolve, reject) => {
    const unbindMigrationToasts = bindMigrationToasts({
      progress: (version, processed, total) => {
        toast.loading(`Migration to v${version}`, {
          id: `migration-${version}`,
          description: `${processed} / ${total}`,
          duration: Infinity,
        })
      },
      success: (version) => {
        toast.success(`Successful migration to v${version}`, { id: `migration-${version}` })
      },
      error: (version, message) => {
        toast.error(`Error migration to v${version}`, {
          id: `migration-${version}`,
          description: message || undefined,
        })
      },
    })
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onerror = () => {
      unbindMigrationToasts()
      reject(request.error)
    }
    request.onsuccess = () => {
      db = request.result
      unbindMigrationToasts()
      resolve(db)
    }

    request.onupgradeneeded = (event) => {
      const database = (event.target as IDBOpenDBRequest).result

      for (const store of stores) {
        if (!database.objectStoreNames.contains(store.name)) {
          const objectStore = database.createObjectStore(store.name, {
            ...(store.keyPath ? { keyPath: store.keyPath } : {}),
            ...(store.autoIncrement !== undefined
              ? { autoIncrement: store.autoIncrement }
              : {}),
          })
          if (store.name === "streamResults") objectStore.createIndex("date", "date")
        }
      }

      const objectStore = (event.target as IDBOpenDBRequest).transaction?.objectStore("streamResults")
      if (objectStore && !objectStore.indexNames.contains("date")) {
        objectStore.createIndex("date", "date")
      }

      const transaction = (event.target as IDBOpenDBRequest).transaction
      if (!transaction) throw new Error("Missing IndexedDB upgrade transaction")
      runMigrations(transaction, event.oldVersion, event.newVersion ?? DB_VERSION)
    }
  })
}

export async function getItem<T>(storeName: string, key: string): Promise<T | null> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly")
    let value: T | null = null
    resolveOnTransactionComplete(transaction, resolve, reject, () => value)
    const store = transaction.objectStore(storeName)
    const request = store.get(key)

    request.onerror = () => reject(request.error)
    request.onsuccess = () => { value = request.result ?? null }
  })
}

export async function set<T>(storeName: string, key: string, value: T): Promise<void> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite")
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const store = transaction.objectStore(storeName)

    const storeConfig = stores.find((s) => s.name === storeName)
    const request = storeConfig?.keyPath
      ? store.put({ ...value, [storeConfig.keyPath]: key })
      : store.put(value, key)

    request.onerror = () => reject(request.error)
  })
}

export async function remove(storeName: string, key: string): Promise<void> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite")
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const store = transaction.objectStore(storeName)
    const request = store.delete(key)

    request.onerror = () => reject(request.error)
  })
}

export async function getAll<T>(storeName: string): Promise<T[]> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly")
    let values: T[] = []
    resolveOnTransactionComplete(transaction, resolve, reject, () => values)
    const store = transaction.objectStore(storeName)
    const request = store.getAll()

    request.onerror = () => reject(request.error)
    request.onsuccess = () => { values = request.result ?? [] }
  })
}

export async function getAllEntries<T>(
  storeName: string,
): Promise<Array<{ key: IDBValidKey; value: T }>> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly")
    const entries: Array<{ key: IDBValidKey; value: T }> = []
    resolveOnTransactionComplete(transaction, resolve, reject, () => entries)
    const store = transaction.objectStore(storeName)
    const request = store.openCursor()

    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return

      entries.push({ key: cursor.primaryKey, value: cursor.value as T })
      cursor.continue()
    }
  })
}

export async function getRecentEntryPage<T>(
  storeName: string,
  indexName: string,
  limit: number,
  before?: IDBValidKey,
): Promise<{ entries: Array<{ key: IDBValidKey; value: T }>; hasMore: boolean; total: number }> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly")
    const entries: Array<{ key: IDBValidKey; value: T }> = []
    let hasMore = false
    let total = 0
    resolveOnTransactionComplete(transaction, resolve, reject, () => ({ entries, hasMore, total }))
    const index = transaction.objectStore(storeName).index(indexName)
    const range = before === undefined ? undefined : IDBKeyRange.upperBound(before, true)
    const request = index.openCursor(range, "prev")
    const countRequest = index.count()

    countRequest.onsuccess = () => { total = countRequest.result }
    countRequest.onerror = () => reject(countRequest.error)

    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return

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
    const transaction = database.transaction(storeName, "readwrite")
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const store = transaction.objectStore(storeName)
    const request = store.clear()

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
    const transaction = database.transaction(storeName, "readwrite")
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
    const transaction = database.transaction(storeName, "readwrite")
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const store = transaction.objectStore(storeName)

    try {
      store.clear()
      for (const entry of entries) {
        store.put(entry.value, entry.key)
      }
    } catch (error) {
      transaction.abort()
      reject(error)
    }
  })
}

export async function deleteItem(storeName: string, key: IDBValidKey): Promise<void> {
  const database = await initDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite")
    resolveOnTransactionComplete(transaction, resolve, reject, () => undefined)
    const store = transaction.objectStore(storeName)
    const request = store.delete(key)

    request.onerror = () => reject(request.error)
  })
}
