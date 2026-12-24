import type { KeyBindings, StreamResult } from "../core/types"
import { normalizeKeyBinds, normalizeSingleTapEvents } from "../core/keyBinds"
import { isValidStreamResult } from "../core/validation"
import { getAllEntries, getRecentEntryPage, put, replaceStore, deleteItem, type EntryPageCursor } from "@/stream/storage/indexedDB"
import { decodeEvents, encodeEvents, isStoredEvents, orderedEvents, type StoredEvents } from "./eventEncoding"

type StoredStreamResult = Omit<StreamResult, "id" | "events" | "keyBinds"> & {
  events: StoredEvents
  keyBinds?: KeyBindings | [string, string?]
}

function isKeyBindings(value: unknown): value is KeyBindings {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const bindings = value as Record<string, unknown>
  return typeof bindings.k1 === "string" && typeof bindings.k2 === "string"
}

function isKeyBindingsArray(value: unknown): value is [string, string?] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 2 &&
    value.every((key): key is string => typeof key === "string")
}

function parseStoredResult(id: string, value: unknown): StreamResult | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const stored = value as Record<string, unknown>
  if (!isStoredEvents(stored.events)) return null

  const storedKeyBinds = stored.keyBinds
  if (storedKeyBinds !== undefined && !isKeyBindingsArray(storedKeyBinds) &&
      !isKeyBindings(storedKeyBinds)) return null

  const bindings: [string?, string?] | undefined = isKeyBindingsArray(storedKeyBinds)
    ? storedKeyBinds
    : isKeyBindings(storedKeyBinds) ? [storedKeyBinds.k1, storedKeyBinds.k2] : undefined
  const keyBinds = normalizeKeyBinds(bindings?.[0], bindings?.[1])
  const events = normalizeSingleTapEvents(decodeEvents(stored.events), keyBinds)
  const result = {
    ...stored,
    id,
    ...(keyBinds ? { keyBinds } : { keyBinds: undefined }),
    events,
  }
  return isValidStreamResult(result) ? result : null
}

function toStoredResult(result: StreamResult): StoredStreamResult {
  const { id: _id, keyBinds, ...resultWithoutId } = result
  const normalizedKeyBinds = normalizeKeyBinds(keyBinds?.[0], keyBinds?.[1])
  const events = normalizeSingleTapEvents(orderedEvents(result.events), normalizedKeyBinds)
  const normalizedResult = {
    ...result,
    ...(normalizedKeyBinds ? { keyBinds: normalizedKeyBinds } : { keyBinds: undefined }),
    events,
  }
  if (!isValidStreamResult(normalizedResult)) throw new Error("Invalid stream result")
  return {
    ...resultWithoutId,
    ...(normalizedKeyBinds ? { keyBinds: normalizedKeyBinds } : {}),
    events: encodeEvents(events),
  }
}

export async function readHistory(): Promise<StreamResult[]> {
  if (typeof window === "undefined") return []
  const entries = await getAllEntries<StoredStreamResult>("streamResults")
  const history: StreamResult[] = []
  for (const { key, value } of entries) {
    if (typeof key !== "string") continue
    const result = parseStoredResult(key, value)
    if (result) history.push(result)
  }
  return history.sort((a, b) => b.date - a.date)
}

export async function readHistoryOnScroll(limit = 500, before?: number | EntryPageCursor, cachedTotal?: number) {
  if (typeof window === "undefined") return { history: [], hasMore: false, nextCursor: undefined, total: 0 }
  const page = await getRecentEntryPage<StoredStreamResult>("streamResults", "date", limit, before, cachedTotal)
  const history = page.entries.flatMap(({ key, value }) => {
    if (typeof key !== "string") return []
    const result = parseStoredResult(key, value)
    return result ? [result] : []
  })
  const last = page.entries.at(-1)
  return {
    history,
    hasMore: page.hasMore,
    nextCursor: last ? { date: last.value.date, key: last.key } satisfies EntryPageCursor : undefined,
    total: page.total,
  }
}

export async function writeHistory(history: StreamResult[]) {
  await replaceStore("streamResults", history.map((result) => ({
    key: result.id, value: toStoredResult(result),
  })))
}

export async function writeHistoryItem(result: StreamResult) {
  await put("streamResults", toStoredResult(result), result.id)
}

export async function removeHistoryItem(id: string) {
  await deleteItem("streamResults", id)
}
