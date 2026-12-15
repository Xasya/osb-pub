import type { StreamRawEvent } from "./types"

export function normalizeKeyBinds(
  first?: string,
  second?: string,
): [string, string?] | undefined {
  if (first) return second ? [first, second] : [first]
  return second ? [second] : undefined
}

export function normalizeSingleTapEvents(
  events: StreamRawEvent[],
  keyBinds?: [string, string?],
): StreamRawEvent[] {
  if (keyBinds?.length !== 1) return events
  return events.map((event) => ({ ...event, key: "k1" }))
}
