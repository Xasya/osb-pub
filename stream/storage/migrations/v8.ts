import type { MigrationDefinition } from "../migrations"

export const V8: MigrationDefinition = {
  version: 8,
  run: (context) => {
    context.forEachRecord(V8.version, (cursor) => {
      const value = cursor.value
      if (removeTapCount(value)) cursor.update(value)
    })
  },
}

export function removeTapCount(value: unknown): boolean {
  if (!value || typeof value !== "object" || !("tapCount" in value)) return false
  delete (value as Record<string, unknown>).tapCount
  return true
}
