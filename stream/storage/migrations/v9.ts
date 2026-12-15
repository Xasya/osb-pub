import { encodeEvents, isStoredEvents } from "../eventEncoding"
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
  if (
    !Array.isArray(events) ||
    !isStoredEvents(events) ||
    (events.length > 0 && Array.isArray(events[0]))
  ) {
    return false
  }
  const record = value as Record<string, unknown>
  record.events = encodeEvents(events as StreamRawEvent[])
  return true
}
