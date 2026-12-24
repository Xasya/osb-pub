import type { MigrationContext, MigrationDefinition } from "../migrations"
import { compactEvents } from "./v9"
import { removeTapCount } from "./v8"

export const V10: MigrationDefinition = {
  version: 10,
  run: (context: MigrationContext, onDone?: () => void) => {
    const { transaction, storeName } = context
    const source = transaction.objectStore(storeName)
    if (source.keyPath !== "id") { onDone?.(); return }

    const database = transaction.db
    const temporaryName = `${storeName}__v10`
    const temporary = database.createObjectStore(temporaryName)
    let pending = 0
    let scanned = false
    let copied = false
    let failed = false

    const fail = (error: unknown) => {
      if (failed) return
      failed = true
      context.fail(V10.version, error)
      try { transaction.abort() } catch { /* already finished */ }
    }

    const copyToFinalStore = () => {
      if (!scanned || pending !== 0 || copied || failed) return
      copied = true

      try {
        // IDBObjectStore.name is readonly. Recreate the store under its final
        // name and copy records inside the same versionchange transaction.
        database.deleteObjectStore(storeName)
        const destination = database.createObjectStore(storeName)
        destination.createIndex("date", "date")

        const request = temporary.openCursor()
        request.onerror = () => fail(request.error)
        request.onsuccess = () => {
          const cursor = request.result
          if (!cursor) {
            database.deleteObjectStore(temporaryName)
            onDone?.()
            return
          }

          try {
            const write = destination.put(cursor.value, cursor.primaryKey)
            write.onerror = () => fail(write.error)
            write.onsuccess = () => {
              context.advance(V10.version)
              cursor.continue()
            }
          } catch (error) {
            fail(error)
          }
        }
      } catch (error) {
        fail(error)
      }
    }

    context.forEachRecord(
      V10.version,
      (cursor) => {
        if (failed) return
        try {
          const value = cursor.value as Record<string, unknown>
          removeTapCount(value)
          compactEvents(value)
          delete value.id
          const request = temporary.put(value, cursor.primaryKey)
          pending++
          request.onerror = () => fail(request.error)
          request.onsuccess = () => {
            pending--
            context.advance(V10.version)
            copyToFinalStore()
          }
        } catch (error) {
          fail(error)
        }
      },
      () => {
        scanned = true
        copyToFinalStore()
      },
      2,
    )
  },
}
