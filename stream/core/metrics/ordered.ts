import type { StreamRawEvent } from "../types"

export function getOrderedEvents(events: StreamRawEvent[]): StreamRawEvent[] {
  for (let index = 1; index < events.length; index++) {
    if (events[index].timestamp < events[index - 1].timestamp) {
      return events.slice().sort((a, b) => a.timestamp - b.timestamp)
    }
  }

  return events
}
