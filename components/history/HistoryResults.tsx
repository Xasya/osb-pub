"use client"

import { memo, useEffect, useRef, useState } from "react"

import type { StreamResult } from "@/stream"

import { ResultCard } from "./ResultCard"

export const HistoryResults = memo(function HistoryResults({
  history,
  sharedResult,
  scrollToId,
  selectedId,
  onSelect,
  onReachEnd,
}: {
  history: StreamResult[]
  sharedResult: StreamResult | null
  scrollToId: string | null
  selectedId: string | null
  onSelect: (id: string) => void
  onReachEnd: () => void
}) {
  const [scrollTop, setScrollTop] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const hasSharedResult = sharedResult && !history.some((result) => result.id === sharedResult.id)
  const results = hasSharedResult ? [sharedResult, ...history] : history
  const itemHeight = 96
  const overscan = 6
  const viewportHeight = 560
  const firstVisible = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan)
  const visibleCount = Math.ceil(viewportHeight / itemHeight) + overscan * 2
  const visibleResults = results.slice(firstVisible, firstVisible + visibleCount)

  useEffect(() => {
    if (!scrollToId) return

    const index = results.findIndex((result) => result.id === scrollToId)
    if (index < 0) return

    const nextScrollTop = Math.max(0, index * itemHeight - (viewportHeight - itemHeight) / 2)
    const list = listRef.current
    if (!list) return

    list.scrollTop = nextScrollTop
    setScrollTop(nextScrollTop)
  }, [scrollToId, results, itemHeight, viewportHeight])

  return (
    <div
      ref={listRef}
      className="min-h-0 flex-1 overflow-y-auto ml-4 pr-2 mr-2"
      onScroll={(event) => {
        const element = event.currentTarget
        setScrollTop(element.scrollTop)
        if (element.scrollTop + element.clientHeight >= element.scrollHeight - itemHeight * 8) onReachEnd()
      }}
    >
      <div className="relative" style={{ height: results.length * itemHeight }}>
        {visibleResults.map((result, index) => (
          <div
            key={result.id}
            className="absolute inset-x-0 top-0 pb-2"
            style={{ transform: `translateY(${(firstVisible + index) * itemHeight}px)` }}
          >
            <ResultCard
              result={result}
              selected={selectedId === result.id}
              onSelect={onSelect}
            />
          </div>
        ))}
      </div>
    </div>
  )
})

export default HistoryResults
