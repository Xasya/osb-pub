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
          ? "border-[#ec5fac]/40 bg-[#ec5fac]/8 shadow-[0_0_20px_rgba(236,95,172,0.08)]"
          : "border-white/6 bg-white/2 hover:border-white/12 hover:bg-white/4",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold tabular-nums text-zinc-50">
              {metrics.bpm.toFixed(2)}
            </span>
            <span className="text-md font-bold text-[#ec5fac] uppercase tracking-wide">BPM</span>
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-zinc-500">
            {result.shared ? `Shared (${formatDate(result.date)})` : formatDate(result.date)}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-md font-semibold text-zinc-300">
            {metrics.unstableRate.toFixed(1)} <span className="text-[12px] text-zinc-500">UR</span>
          </div>
          <div className="mt-0.75 font-mono text-[12px] text-zinc-500">
            {result.mode === "time" && result.limit + "s | "}
            {result.events.length} taps
          </div>
        </div>
      </div>
    </button>
  )
})

export default ResultCard
