import type { StreamResult } from "@/stream"

export function formatDate(dateMs: number) {
  const date = new Date(dateMs)
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
}

export function formatRawResult(result: StreamResult) {
  const { events, ...metadata } = result
  return JSON.stringify({ ...metadata, events }, null, 2)
}
