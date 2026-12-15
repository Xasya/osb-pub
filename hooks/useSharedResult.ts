"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { useStreamStats, type StreamResult } from "@/stream"
import { extractShareValue, resolveShare, SHARE_PARAM } from "@/stream/share"

export function useSharedResult({
  onResolved,
}: {
  onResolved: (result: StreamResult) => void
}) {
  const history = useStreamStats((state) => state.history)

  const [sharedResult, setSharedResult] = useState<StreamResult | null>(null)

  const applyResolvedResult = useCallback((result: StreamResult) => {
    const exists = useStreamStats.getState().history.some((r) => r.id === result.id)
    if (!exists) {
      setSharedResult({
        ...result,
        shared: true,
      })
    }
    onResolved(result)
  }, [onResolved])

  useEffect(() => {
    const url = new URL(window.location.href)
    const raw = url.searchParams.get(SHARE_PARAM)
    if (!raw) return

    const controller = new AbortController()
    void resolveShare(raw, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        if (!result) {
          toast.error("Score not found")
          return
        }

        applyResolvedResult(result)
        url.searchParams.delete(SHARE_PARAM)
        window.history.replaceState(null, "", url.toString())
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.error("Shared result could not be loaded:", error)
        toast.error("Failed to load shared result")
      })

    return () => controller.abort()
  }, [applyResolvedResult])

  useEffect(() => {
    let requestId = 0

    const handlePaste = (event: ClipboardEvent) => {
      const pasted = event.clipboardData?.getData("text/plain")
      if (!pasted) return

      const raw = extractShareValue(pasted)
      if (!raw) return

      const currentRequest = ++requestId
      void resolveShare(raw)
        .then((result) => {
          if (currentRequest !== requestId) return
          if (!result) {
            toast.error("Score not found")
            return
          }

          applyResolvedResult(result)
        })
        .catch((error: unknown) => {
          if (currentRequest !== requestId) return
          console.error("Pasted shared result could not be loaded:", error)
          toast.error("Failed to load shared result")
        })
    }

    window.addEventListener("paste", handlePaste)
    return () => {
      requestId++
      window.removeEventListener("paste", handlePaste)
    }
  }, [applyResolvedResult])

  useEffect(() => {
    if (sharedResult && history.some((r) => r.id === sharedResult.id)) {
      setSharedResult(null)
    }
  }, [history, sharedResult])

  return { sharedResult }
}
