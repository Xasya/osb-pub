import type { StreamResult } from "./types"

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
}

export function isValidStreamResult(value: unknown): value is StreamResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false

  const result = value as Record<string, unknown>
  if (
    typeof result.id !== "string" ||
    result.id.trim().length === 0 ||
    !isNonNegativeFiniteNumber(result.date) ||
    !Number.isSafeInteger(Math.floor(result.date / 1000)) ||
    (result.mode !== "time" && result.mode !== "clicks") ||
    !isNonNegativeFiniteNumber(result.limit) ||
    result.limit === 0 ||
    !Number.isSafeInteger(Math.round(result.limit * 100)) ||
    !isNonNegativeFiniteNumber(result.duration) ||
    !Number.isSafeInteger(Math.round(result.duration * 100)) ||
    (result.bpm !== undefined && !isNonNegativeFiniteNumber(result.bpm)) ||
    (result.unstableRate !== undefined && !isNonNegativeFiniteNumber(result.unstableRate)) ||
    (result.shared !== undefined && typeof result.shared !== "boolean")
  ) {
    return false
  }

  if (result.keyBinds !== undefined) {
    if (
      !Array.isArray(result.keyBinds) ||
      result.keyBinds.length < 1 ||
      result.keyBinds.length > 2 ||
      result.keyBinds.some((binding) => typeof binding !== "string")
    ) {
      return false
    }
  }

  if (!Array.isArray(result.events) || result.events.length < 2) return false
  if (result.mode === "clicks" && result.events.length > Math.ceil(result.limit)) return false

  let previousTimestamp = -1
  let lastEventEnd = 0
  for (const event of result.events) {
    if (!event || typeof event !== "object" || Array.isArray(event)) return false
    const rawEvent = event as Record<string, unknown>
    if (
      !isNonNegativeFiniteNumber(rawEvent.timestamp) ||
      !Number.isSafeInteger(Math.round(rawEvent.timestamp * 10)) ||
      !isNonNegativeFiniteNumber(rawEvent.hold) ||
      !Number.isSafeInteger(Math.round(rawEvent.hold * 0.5)) ||
      (rawEvent.key !== "k1" && rawEvent.key !== "k2") ||
      rawEvent.timestamp < previousTimestamp ||
      (Array.isArray(result.keyBinds) &&
        result.keyBinds.length === 1 &&
        result.keyBinds[0] !== "" &&
        rawEvent.key !== "k1") ||
      (result.mode === "time" && rawEvent.timestamp > result.limit * 1000)
    ) {
      return false
    }
    previousTimestamp = rawEvent.timestamp
    const eventEnd = rawEvent.timestamp + rawEvent.hold
    if (!Number.isFinite(eventEnd)) return false
    lastEventEnd = Math.max(lastEventEnd, eventEnd)
  }

  return lastEventEnd <= result.duration * 1000 + 10
}
