import type { MigrationContext, MigrationDefinition } from "../migrations"
import { compactEvents } from "./v9"
import { removeTapCount } from "./v8"

export const V10: MigrationDefinition = {
  version: 10,
  run: (context: MigrationContext) => {
    const { transaction, storeName } = context
    const store = transaction.objectStore(storeName)
    if (store.keyPath !== "id") return

    const records: Array<{ key: IDBValidKey; value: Record<string, unknown> }> = []

    context.forEachRecord(
      V10.version,
      (cursor) => {
        const value = cursor.value as Record<string, unknown>
        removeTapCount(value)
        compactEvents(value)
        delete value.id
        records.push({ key: cursor.primaryKey, value })
      },
      () => {
        transaction.db.deleteObjectStore(storeName)
        const newStore = transaction.db.createObjectStore(storeName)
        newStore.createIndex("date", "date")
        let index = 0
        const writeNext = () => {
          const record = records[index]
          if (!record) return

          const putRequest = newStore.put(record.value, record.key)
          putRequest.onerror = () => context.fail(V10.version, putRequest.error)
          putRequest.onsuccess = () => {
            context.advance(V10.version)
            index++
            writeNext()
          }
        }
        writeNext()
      },
    )
  },
}
