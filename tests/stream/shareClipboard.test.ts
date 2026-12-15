import { afterEach, describe, expect, it, vi } from "vitest"
import { copyToClipboard } from "@/stream/share/clipboard"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("share link clipboard", () => {
  it("uses the Clipboard API when available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })

    await copyToClipboard("https://share.test/share/abc")

    expect(writeText).toHaveBeenCalledWith("https://share.test/share/abc")
  })

  it("falls back to a temporary input when the Clipboard API rejects", async () => {
    const remove = vi.fn()
    const textarea = {
      value: "",
      style: {},
      setAttribute: vi.fn(),
      select: vi.fn(),
      remove,
    }
    const execCommand = vi.fn().mockReturnValue(true)
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    })
    vi.stubGlobal("document", {
      body: { appendChild: vi.fn() },
      createElement: vi.fn().mockReturnValue(textarea),
      execCommand,
    })

    await copyToClipboard("https://share.test/share/abc")

    expect(execCommand).toHaveBeenCalledWith("copy")
    expect(textarea.value).toBe("https://share.test/share/abc")
    expect(remove).toHaveBeenCalled()
  })
})
