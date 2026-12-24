"use client"

import { memo } from "react"
import { cn } from "cn"

import type { StreamResult } from "@/stream"
import { calculateResultMetrics } from "@/stream/core/analysis"

import { formatDate } from "./format"

type Metrics = ReturnType<typeof calculateResultMetrics>
const metricsCache = new WeakMap<StreamResult, Metrics>()

function getMetrics(result: StreamResult): Metrics {
  let m = metricsCache.get(result)
  if (!m) {
    m = calculateResultMetrics(result)
    metricsCache.set(result, m)
  }
  return m
}

export const ResultCard = memo(function ResultCard({
  result,
  selected,
  onSelect,
}: {
  result: StreamResult
  selected: boolean
  onSelect: (id: string) => void
}) {

  const metrics = getMetrics(result)
  return (
    <button
      type="button"
      onClick={() => onSelect(result.id)}
      className={cn(
        "group w-full rounded-xl border p-3.5 text-left transition-colors duration-200",
        selected
          ? "bg-accent/8 border-accent/50 shadow-[0_0_20px_rgba(236,95,172,0.08)]"
          : "border-foreground/10 bg-foreground/2 hover:border-foreground/10 hover:bg-foreground/5",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-foreground">
              {metrics.bpm.toFixed(2)}
            </span>
            <span className="text-md font-bold text-accent uppercase tracking-wide">BPM</span>
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-foreground/40">
            {result.shared ? `Shared (${formatDate(result.date)})` : formatDate(result.date)}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-md font-semibold text-foreground/70">
            {metrics.unstableRate.toFixed(1)} <span className="text-[12px] text-foreground/40">UR</span>
          </div>
          <div className="mt-0.75 font-mono text-[12px] text-foreground/40">
            {result.mode === "time" && result.limit + "s | "}
            {result.events.length} taps
          </div>
        </div>
      </div>
    </button>
  )
})

export default ResultCard
