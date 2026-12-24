import { isStoredEvents } from "../eventEncoding"
import type { MigrationDefinition } from "../migrations"

export const V11: MigrationDefinition = {
  version: 11,
  run: (context) => {
    context.forEachRecord(V11.version, (cursor) => {
      const value = cursor.value
      if (!value || typeof value !== "object" ||
          !isStoredEvents((value as Record<string, unknown>).events)) {
        cursor.delete()
      }
    })
  },
}
