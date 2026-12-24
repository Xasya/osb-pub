"use client"

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { cn } from "cn"

import { Copy, Download, ExternalLink, LoaderCircle, Trash2 } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { useStreamStats, useKeyBindings, formatKey, type StreamResult } from "@/stream"
import { buildShareUrl, buildShortShareUrl, SHARE_WORKER_URL, ShareRateLimitError } from "@/stream/share"
import { copyToClipboard } from "@/stream/share/clipboard"
import { calculateResultMetrics } from "@/stream/core/analysis"

import { useOffline } from "next/offline"

import { formatDate } from "./format"
import { RawDataDialog } from "./RawDataDialog"

function HoldToDeleteButton({ onDelete }: { onDelete: () => void }) {
  const [showDeleteHint, setShowDeleteHint] = useState(false)
  const [isHolding, setIsHolding] = useState(false)
  const deleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const deleteTriggered = useRef(false)
  const deleteStartedAt = useRef<number | null>(null)
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleDeleteDown = () => {
    deleteTriggered.current = false
    deleteStartedAt.current = performance.now()
    setIsHolding(true)

    deleteTimer.current = setTimeout(() => {
      deleteTriggered.current = true
      deleteTimer.current = null
      setIsHolding(false)
      onDelete()
    }, 600)
  }

  const handleDeleteUp = () => {
    const wasDeleted = deleteTriggered.current
    const heldLongEnough =
      deleteStartedAt.current !== null && performance.now() - deleteStartedAt.current > 250
    deleteTriggered.current = false
    deleteStartedAt.current = null
    setIsHolding(false)

    if (deleteTimer.current) {
      clearTimeout(deleteTimer.current)
      deleteTimer.current = null
    }

    if (wasDeleted || heldLongEnough) return

    setShowDeleteHint(true)

    if (hintTimer.current) {
      clearTimeout(hintTimer.current)
    }

    hintTimer.current = setTimeout(() => {
      setShowDeleteHint(false)
    }, 3000)
  }

  return (
    <Button
      variant="destructive"
      className={cn(
        "bg-destructive/40! relative flex min-w-0 items-center gap-2 overflow-hidden duration-300",
        isHolding && "min-w-18",
      )}
      onMouseDown={handleDeleteDown}
      onMouseUp={handleDeleteUp}
      onMouseLeave={() => {
        setIsHolding(false)

        if (deleteTimer.current) {
          clearTimeout(deleteTimer.current)
          deleteTimer.current = null
        }
      }}
    >
      <motion.div
        className="absolute inset-y-0 left-0 bg-foreground/20"
        initial={false}
        animate={{ width: isHolding ? "100%" : 0 }}
        transition={{ duration: 0.6, ease: "linear" }}
      />

      <Trash2 className="relative z-10 size-4 shrink-0" />

      <motion.span
        className="relative z-10 inline-block overflow-hidden whitespace-nowrap text-xs"
        initial={false}
        animate={{
          maxWidth: showDeleteHint ? 100 : 0,
          opacity: showDeleteHint ? 1 : 0,
          marginRight: showDeleteHint ? 0 : -8,
        }}
        transition={{
          duration: 0.3,
          ease: "easeInOut",
        }}
      >
        hold to delete
      </motion.span>
    </Button>
  )
}

export const ResultDetail = memo(function ResultDetail({
  result,
  sharedResult,
  onDelete,
}: {
  result: StreamResult
  sharedResult: StreamResult | null
  onDelete: () => void
}) {
  const isOffline = useOffline()
  const bindings = useKeyBindings((state) => state.bindings)
  const [shareMenuOpen, setShareMenuOpen] = useState(false)
  const [isShortLinkPending, setIsShortLinkPending] = useState(false)
  const [shortLinkCooldown, setShortLinkCooldown] = useState(0)
  const shortLinkPending = useRef(false)

  useEffect(() => {
    if (shortLinkCooldown <= 0) return
    const timer = window.setTimeout(() => {
      setShortLinkCooldown((remaining) => Math.max(0, remaining - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [shortLinkCooldown])

  const metrics = useMemo(() => calculateResultMetrics(result), [result])

  const handleShare = useCallback(async (format: "short" | "full") => {
    const requestedFormat = format
    try {
      let url: string

      if (format === "short") {
        try {
          url = await buildShortShareUrl(result)
        } catch (error) {
          console.error("Short link generation failed:", error)

          if (error instanceof ShareRateLimitError) {
            setShortLinkCooldown((current) => Math.max(current, error.retryAfterSeconds))
          }

          url = await buildShareUrl(result)
          format = "full"
        }
      } else {
        url = await buildShareUrl(result)
      }

      await copyToClipboard(url)

      if (format === "short") {
        toast.success("Short link copied")
      } else if (requestedFormat === "short") {
        toast.warning("Short link unavailable, full link copied")
      } else {
        toast.success("Full link copied")
        setTimeout(() => setShareMenuOpen(false), 400)
      }
    } catch (error) {
      console.error("Share failed:", error)
      toast.error("Copy failed")
    }
  }, [result])

  const handleShortShare = useCallback(async () => {
    if (shortLinkPending.current) return

    shortLinkPending.current = true
    setIsShortLinkPending(true)

    try {
      await handleShare("short")
    } finally {
      shortLinkPending.current = false
      setIsShortLinkPending(false)
    }
  }, [handleShare])

  const addHistory = useStreamStats((state) => state.addHistory)

  const handleSave = useCallback(async () => {
    if (!sharedResult) return

    await addHistory(sharedResult)
    toast.success("Score saved to history")
  }, [sharedResult, addHistory])

  return (
    <div className="flex ml-auto items-center gap-4 text-nowrap">
      <div className="text-sm font-medium text-foreground/50">
        {formatDate(result.date)}
      </div>

      <div className="inline-flex items-center gap-1.5 rounded-md bg-foreground/5 px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-foreground/50 ring-1 ring-foreground/7">
        {result.mode} ·{" "}
        {result.mode === "time" && result.duration + "s /"}{" "}
        {result.limit}
        {result.mode === "time" && "s"}
      </div>

      <div className="border h-5" />

      {(["k1", "k2"] as const).map((key, index) => {
        const keyBind = result.keyBinds
          ? result.keyBinds[index]
          : bindings[key];
        if (!keyBind) return null;
        return (
          <div
            key={key}
            className={cn(
              "inline-flex text-[.8rem] items-center rounded-md px-2.25 py-1 font-mono font-bold uppercase tracking-wider ring-1 text-foreground/80",
              key === "k1"
                ? "ring-pink-400/10 bg-pink-400/20"
                : "ring-sky-400/10 bg-sky-400/20",
            )}
          >
            <p className="border-r pr-2 mr-2">
              {formatKey(keyBind)}
            </p>
            {metrics.keyCounts?.[key] ?? 0}
          </div>
        )
      })}

      <div className="border h-5" />

      <div className="flex items-center gap-2 flex-1">
        <RawDataDialog result={result} />

        {SHARE_WORKER_URL && !isOffline ? <DropdownMenu
          open={shareMenuOpen}
          onOpenChange={(open) => {
            if (open || !shortLinkPending.current) setShareMenuOpen(open)
          }}
        >
          <Tooltip delayDuration={500}>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <ExternalLink className="size-4" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom">Share result</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" sideOffset={6} className="text-nowrap w-fit px-1 border-4!">
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault()
                void handleShortShare()
              }}
              disabled={isShortLinkPending || shortLinkCooldown > 0}
              className="pr-4 hover:bg-accent/22!"
            >
              <span className="relative size-4">
                <AnimatePresence mode="wait" initial={false}>
                  {isShortLinkPending ?
                    <LoaderCircle className="ml-auto size-4 animate-spin" />
                    : shortLinkCooldown > 0 ? (
                      <motion.span
                        key="short-cooldown"
                        className="absolute inset-0 flex items-center justify-center text-[10px] tabular-nums"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                      >{shortLinkCooldown}</motion.span>
                    )
                      : (
                        <motion.span
                          key="short-copy"
                          className="absolute inset-0"
                          initial={{ opacity: 0, scale: 0.5, rotate: 35 }}
                          animate={{ opacity: 1, scale: 1, rotate: 0 }}
                          exit={{ opacity: 0, scale: 0.5, rotate: -35 }}
                          transition={{ duration: 0.16 }}
                        ><Copy className="size-4" /></motion.span>
                      )}
                </AnimatePresence>
              </span>
              {shortLinkCooldown > 0 ? `Rate limit cooldown` : "Copy short link"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void handleShare("full")} disabled={isShortLinkPending} className="pr-4 hover:bg-accent/22!">
              <Copy className="size-4" />
              Copy full URL
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu> : (
          <Tooltip delayDuration={500}>
            <TooltipTrigger asChild>
              <Button variant="outline" onClick={() => void handleShare("full")}>
                <ExternalLink className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Share result (full url)</TooltipContent>
          </Tooltip>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {sharedResult && result.id === sharedResult.id ? (
            <motion.div
              key="save"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Tooltip delayDuration={500}>
                <TooltipTrigger asChild>
                  <Button onClick={handleSave} variant="activePink">
                    <Download className="size-4" />
                  </Button>
                </TooltipTrigger>

                <TooltipContent side="bottom">Save to history</TooltipContent>
              </Tooltip>
            </motion.div>
          ) : !sharedResult ? (
            <HoldToDeleteButton onDelete={onDelete} />
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
})

export default ResultDetail
