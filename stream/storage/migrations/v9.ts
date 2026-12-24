import { encodeEvents } from "../eventEncoding"
import type { StreamRawEvent } from "../../core/types"
import type { MigrationDefinition } from "../migrations"

export const V9: MigrationDefinition = {
  version: 9,
  run: (context) => {
    context.forEachRecord(V9.version, (cursor) => {
      const value = cursor.value
      if (compactEvents(value)) cursor.update(value)
    })
  },
}

export function compactEvents(value: unknown): boolean {
  if (!value || typeof value !== "object" || !("events" in value)) return false
  const events = (value as { events: unknown }).events
  if (!isLegacyRawEvents(events)) return false
  ;(value as Record<string, unknown>).events = encodeEvents(events)
  return true
}

function isLegacyRawEvents(value: unknown): value is StreamRawEvent[] {
  return Array.isArray(value) && value.every((event) => {
    if (!event || typeof event !== "object" || Array.isArray(event)) return false
    const item = event as Partial<StreamRawEvent>
    return typeof item.timestamp === "number" && Number.isFinite(item.timestamp) &&
      item.timestamp >= 0 && (item.key === "k1" || item.key === "k2") &&
      typeof item.hold === "number" && Number.isFinite(item.hold) && item.hold >= 0
  })
}
