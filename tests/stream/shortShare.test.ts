import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { StreamResult } from "@/stream/core/types"

const result: StreamResult = {
  id: "test-result",
  date: 1700000000000,
  mode: "time",
  limit: 10,
  duration: 1,
  events: [
    { timestamp: 0, key: "k1", hold: 10 },
    { timestamp: 100, key: "k2", hold: 10 },
  ],
}

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv("NEXT_PUBLIC_SHARE_WORKER_URL", "https://worker.test/")
  vi.stubGlobal("window", { location: { origin: "https://app.test" } })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("short share links", () => {
  it("posts an encoded result and builds a link from the returned code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ code: "abc_123" }))
    vi.stubGlobal("fetch", fetchMock)
    const share = await import("@/stream/share/share")

    expect(await share.buildShortShareUrl(result)).toBe("https://app.test/share/abc_123")
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe("https://worker.test/")
    expect(options.method).toBe("POST")
    const body = JSON.parse(options.body)
    expect(body.page).toBe("/history")
    expect(await share.decodeShare(body.r)).toMatchObject({ id: result.id })
  })

  it.each([[ "12", 12 ], [ "invalid", 60 ], [ "", 60 ]])(
    "reports rate limits with Retry-After %s",
    async (header, seconds) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
        new Response("", { status: 429, headers: { "Retry-After": header } }),
      ))
      const share = await import("@/stream/share/share")
      await expect(share.buildShortShareUrl(result)).rejects.toMatchObject({
        name: "ShareRateLimitError",
        retryAfterSeconds: seconds,
      })
    },
  )

  it("rejects invalid codes and worker errors", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ code: "../bad" }))
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
    vi.stubGlobal("fetch", fetchMock)
    const share = await import("@/stream/share/share")
    await expect(share.buildShortShareUrl(result)).rejects.toThrow("Share worker returned no code")
    await expect(share.buildShortShareUrl(result)).rejects.toThrow("503: unavailable")
  })

  it("resolves a short code and forwards the abort signal", async () => {
    const share = await import("@/stream/share/share")
    const payload = await share.encodeShare(result)
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ r: payload }))
    vi.stubGlobal("fetch", fetchMock)
    const signal = new AbortController().signal
    expect(await share.resolveShare("abc_123", signal)).toMatchObject({ id: result.id })
    expect(fetchMock).toHaveBeenCalledWith(new URL("https://worker.test/abc_123"), {
      headers: { Accept: "application/json" }, signal,
    })
  })

  it("handles missing codes and invalid worker responses", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(Response.json({ r: 123 }))
      .mockResolvedValueOnce(new Response("", { status: 500 }))
    vi.stubGlobal("fetch", fetchMock)
    const share = await import("@/stream/share/share")
    expect(await share.resolveShare("abc_123")).toBeNull()
    await expect(share.resolveShare("abc_123")).rejects.toThrow("invalid response")
    await expect(share.resolveShare("abc_123")).rejects.toThrow("500")
    expect(await share.resolveShare("invalid code!")).toBeNull()
  })

  it("resolves inline payloads without a network request", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const share = await import("@/stream/share/share")
    expect(await share.resolveShare(await share.encodeShare(result))).toMatchObject({ id: result.id })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("reports a missing worker configuration", async () => {
    vi.stubEnv("NEXT_PUBLIC_SHARE_WORKER_URL", "")
    const share = await import("@/stream/share/share")
    await expect(share.buildShortShareUrl(result)).rejects.toThrow("not configured")
    await expect(share.resolveShare("abc_123")).rejects.toThrow("not configured")
  })
})
