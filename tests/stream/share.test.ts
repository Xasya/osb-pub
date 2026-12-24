import { afterEach, describe, expect, it, vi } from "vitest"
import {
  buildShareUrl,
  decodeResult,
  decodeShare,
  encodeResult,
  extractShareValue,
  SHARE_PARAM,
} from "@/stream/share"
import { transformShareBytes } from "@/stream/share/shareCodec"
import type { StreamResult } from "@/stream"

afterEach(() => vi.unstubAllGlobals())

const result: StreamResult = {
  id: "d7ec43b2-b9ea-47fb-ac54-3c61d7366e49",
  date: 1790092345803,
  mode: "time",
  limit: 10,
  duration: 1.82,
  events: [
    {
      timestamp: 0,
      key: "k1",
      hold: 111.2,
    },
    {
      timestamp: 108.4,
      key: "k2",
      hold: 89.2,
    },
    {
      timestamp: 204,
      key: "k1",
      hold: 82.2,
    },
    {
      timestamp: 293.2,
      key: "k2",
      hold: 74.2,
    },
  ],
}

describe("result sharing", () => {
  it("round-trips compact UUID results at the encoded precision", () => {
    const decoded = decodeResult(encodeResult(result))
    expect(decoded).toMatchObject({
      id: result.id,
      date: Math.floor(result.date / 1000) * 1000,
      mode: result.mode,
      limit: result.limit,
      duration: result.duration,
    })
    expect(decoded.events).toEqual([
      { timestamp: 0, key: "k1", hold: 112 },
      { timestamp: 108.4, key: "k2", hold: 90 },
      { timestamp: 204, key: "k1", hold: 82 },
      { timestamp: 293.2, key: "k2", hold: 74 },
    ])
    expect(decoded).not.toHaveProperty("tapCount")
  })

  it("round-trips string ids", () => {
    const custom = { ...result, id: "id" }
    expect(decodeResult(encodeResult(custom)).id).toBe("id")
  })

  it("rejects internally inconsistent results before sharing", () => {
    expect(() =>
      encodeResult({
        ...result,
        events: [
          ...result.events,
          { timestamp: 10_001, key: "k1", hold: 1 },
        ],
      }),
    ).toThrow("Invalid stream result")
  })

  it("quantizes event timestamps to tenths of a millisecond and holds to two milliseconds", () => {
    const precise = {
      ...result,
      events: [
        { timestamp: 0, key: "k1" as const, hold: 96.79999999701977 },
        { timestamp: 96.79999999701977, key: "k2" as const, hold: 0.123456 },
      ],
    }

    expect(decodeResult(encodeResult(precise)).events).toEqual([
      { timestamp: 0, key: "k1", hold: 96 },
      { timestamp: 96.8, key: "k2", hold: 0 },
    ])
  })

  it("round-trips key bindings as an array", () => {
    const custom = { ...result, keyBinds: ["KeyA", "KeyS"] as [string, string] }
    expect(decodeResult(encodeResult(custom)).keyBinds).toEqual(["KeyA", "KeyS"])
  })

  it("omits an unassigned second key binding when decoding", () => {
    const custom: StreamResult = { ...result, keyBinds: ["KeyA"] }
    expect(decodeResult(encodeResult(custom)).keyBinds).toEqual(["KeyA"])
  })

  it("compacts a second-only binding and treats its events as single taps", () => {
    const custom: StreamResult = { ...result, keyBinds: ["", "KeyA"] }
    const decoded = decodeResult(encodeResult(custom))
    expect(decoded.keyBinds).toEqual(["KeyA"])
    expect(decoded.events.every((event) => event.key === "k1")).toBe(true)
  })

  it("returns null for malformed share data", async () => {
    expect(await decodeShare("not-valid-data")).toBeNull()
  })

  it("limits transformed output when a maximum is provided", async () => {
    const compressed = await transformShareBytes(
      new Uint8Array(1024),
      new CompressionStream("deflate-raw"),
    )

    await expect(
      transformShareBytes(
        compressed,
        new DecompressionStream("deflate-raw"),
        128,
      ),
    ).rejects.toThrow("Share data too large")
  })

  it("rejects truncated binary results and overflowing integers", () => {
    expect(() => decodeResult(new Uint8Array([0]))).toThrow()
    expect(() =>
      decodeResult(new Uint8Array([0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 127])),
    ).toThrow()
  })

  it("builds a URL with the share payload in its path", async () => {
    vi.stubGlobal("window", { location: { href: "https://share.test/", origin: "https://share.test" } })
    const url = await buildShareUrl(result)
    expect(new URL(url).pathname).toMatch(/^\/share\/[A-Za-z0-9_-]+$/)
    const shareValue = extractShareValue(url)
    expect(shareValue).not.toBeNull()
    expect(await decodeShare(shareValue!)).toMatchObject({ id: result.id })
  })

  it("extracts share values from generated URLs, legacy URLs, JSON, and raw tokens", () => {
    expect(extractShareValue("https://share.test/share/abc_123")).toBe("abc_123")
    expect(extractShareValue(`https://share.test/history?${SHARE_PARAM}=abc_123`)).toBe("abc_123")
    expect(extractShareValue("https://share.test/history?qwe=abc_123")).toBeNull()
    expect(extractShareValue('{"r":"abc_123"}')).toBe("abc_123")
    expect(extractShareValue("abc_123")).toBe("abc_123")
    expect(extractShareValue("not a share link")).toBeNull()
  })
})
