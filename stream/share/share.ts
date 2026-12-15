import type { StreamResult } from "../core/types"
import {
  decodeShare as decodeCompressedShare,
  toBase64Url,
  encodeResult,
  transformShareBytes,
} from "./shareCodec"

export { decodeResult, encodeResult, isValidScorePayload } from "./shareCodec"

export const SHARE_PARAM = ""

export async function encodeShare(result: StreamResult) {
  const packed = await transformShareBytes(encodeResult(result), new CompressionStream("deflate-raw"))
  return toBase64Url(packed)
}

export async function decodeShare(value: string): Promise<StreamResult | null> {
  return decodeCompressedShare(value)
}

export async function buildShareUrl(result: StreamResult) {
  const payload = await encodeShare(result)
  const url = new URL(`/share/${payload}`, window.location.origin)
  return url.toString()
}

/** Origin of the short-link worker (kv-worker), when configured. */
export const SHARE_WORKER_URL = process.env.NEXT_PUBLIC_SHARE_WORKER_URL?.replace(/\/+$/, "")

const DEFAULT_SHARE_PAGE = "/history"

const SHARE_CODE_RE = /^[A-Za-z0-9_-]{4,64}$/
const SHARE_VALUE_RE = /^[A-Za-z0-9_-]{4,262144}$/

export function extractShareValue(input: string): string | null {
  const value = input.trim()
  if (!value) return null

  try {
    const parsed: unknown = JSON.parse(value)
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "r" in parsed &&
      typeof parsed.r === "string" &&
      SHARE_VALUE_RE.test(parsed.r)
    ) {
      return parsed.r
    }
  } catch {
    // Shared links are usually pasted as URLs or tokens, not JSON.
  }

  try {
    const baseUrl =
      typeof window === "undefined" ? "https://share.invalid" : window.location.origin
    const url = new URL(value, baseUrl)
    const queryValue = url.searchParams.get(SHARE_PARAM)
    if (queryValue && SHARE_VALUE_RE.test(queryValue)) return queryValue

    const sharePath = url.pathname.match(/^\/share\/([A-Za-z0-9_-]{4,262144})\/?$/)
    if (sharePath) return sharePath[1]

    if (SHARE_WORKER_URL && url.origin === new URL(SHARE_WORKER_URL).origin) {
      const workerPath = url.pathname.match(/^\/([A-Za-z0-9_-]{4,64})\/?$/)
      if (workerPath) return workerPath[1]
    }
  } catch {
    // Continue with the raw-token checks below.
  }

  if (SHARE_VALUE_RE.test(value)) return value

  const tokens = value.match(/[A-Za-z0-9_-]{16,262144}/g) ?? []
  return tokens.sort((a, b) => b.length - a.length)[0] ?? null
}

export class ShareRateLimitError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("Share creation rate limit exceeded")
    this.name = "ShareRateLimitError"
  }
}
/**
 * Stores the encoded result in the worker's KV and returns a short URL like
 * `https://example.com/share/<code>` — only the code travels in the URL.
 * Sharing the same result twice returns the same link.
 */
export async function buildShortShareUrl(result: StreamResult): Promise<string> {
  if (!SHARE_WORKER_URL) throw new Error("NEXT_PUBLIC_SHARE_WORKER_URL is not configured")

  const payload = await encodeShare(result)

  const response = await fetch(`${SHARE_WORKER_URL}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ r: payload, page: DEFAULT_SHARE_PAGE }),
  })

  if (!response.ok) {
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("Retry-After"))
      throw new ShareRateLimitError(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60)
    }

    const details = await response.text().catch(() => "")
    throw new Error(
      `Share worker failed with status ${response.status}${details ? `: ${details}` : ""}`,
    )
  }

  const data = (await response.json()) as { code?: unknown }
  if (typeof data.code !== "string" || !SHARE_CODE_RE.test(data.code)) {
    throw new Error("Share worker returned no code")
  }

  const url = new URL(`/share/${data.code}`, window.location.origin)
  return url.toString()
}

/**
 * Resolves a share value: either an inline payload or a short code expanded by the worker.
 */
export async function resolveShare(
  value: string,
  signal?: AbortSignal,
): Promise<StreamResult | null> {
  const inline = await decodeShare(value)
  if (inline) return inline

  if (!SHARE_CODE_RE.test(value)) return null
  if (!SHARE_WORKER_URL) throw new Error("NEXT_PUBLIC_SHARE_WORKER_URL is not configured")

  const endpoint = new URL(value, `${SHARE_WORKER_URL}/`)
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    signal,
  })
  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error(`Share worker failed with status ${response.status}`)
  }

  const data = (await response.json()) as { r?: unknown }
  if (typeof data.r !== "string") {
    throw new Error("Share worker returned an invalid response")
  }
  return await decodeShare(data.r)
}
