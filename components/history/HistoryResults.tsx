"use client"

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"

import type { StreamResult } from "@/stream"

import { ResultCard } from "./ResultCard"

const ITEM_HEIGHT = 96
const OVERSCAN = 6
const STEP = 12
const EASE = [0.25, 1, 0.5, 1] as const

const variants = {
  exit: (animated: boolean) =>
    animated
      ? {
        opacity: 0,
        x: -32,
        scale: 0.96,
        transition: { duration: 0.24, ease: EASE },
      }
      : { opacity: 1, transition: { duration: 0 } },
}

const TRANSITION = {
  opacity: { duration: 0.18 },
  x: { duration: 0.24, ease: EASE },
  scale: { duration: 0.24, ease: EASE },
  y: { duration: 0.24, ease: EASE },
}

const ROW_STYLE = { height: ITEM_HEIGHT }
const ANIMATE_BASE = { opacity: 1, x: 0, scale: 1 }

const Row = memo(function Row({
  result,
  y,
  fresh,
  removal,
  selected,
  onSelect,
}: {
  result: StreamResult
  y: number
  fresh: boolean
  removal: boolean
  selected: boolean
  onSelect: (id: string) => void
}) {
  const initial = useMemo(
    () => (fresh ? { opacity: 0, x: -16, scale: 0.96, y } : { ...ANIMATE_BASE, y }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [], // initial нужен только при монтировании
  )
  const animate = useMemo(() => ({ ...ANIMATE_BASE, y }), [y])

  return (
    <motion.div
      custom={removal}
      variants={variants}
      initial={initial}
      animate={animate}
      exit="exit"
      transition={TRANSITION}
      className="absolute inset-x-0 top-0 pb-2 will-change-transform"
      style={ROW_STYLE}
    >
      <ResultCard result={result} selected={selected} onSelect={onSelect} />
    </motion.div>
  )
})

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
  const listRef = useRef<HTMLDivElement>(null)
  const [firstVisible, setFirstVisible] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(560)

  const prevResultsRef = useRef<StreamResult[] | null>(null)
  const removalRef = useRef(false)
  const seenIdsRef = useRef<Set<string> | null>(null)

  const rafRef = useRef(0)
  const nearEndRef = useRef(false)
  const onReachEndRef = useRef(onReachEnd)
  onReachEndRef.current = onReachEnd

  const results = useMemo(() => {
    const hasShared = sharedResult && !history.some((r) => r.id === sharedResult.id)
    const next = hasShared ? [sharedResult, ...history] : history

    const prev = prevResultsRef.current
    if (prev && prev !== next) {
      const nextIds = new Set(next.map((r) => r.id))
      removalRef.current = prev.some((r) => !nextIds.has(r.id))
    }
    return next
  }, [history, sharedResult])

  if (seenIdsRef.current === null) {
    seenIdsRef.current = new Set(results.map((r) => r.id))
  }

  const resultsRef = useRef(results)
  resultsRef.current = results

  useEffect(() => {
    prevResultsRef.current = results
    removalRef.current = false
    seenIdsRef.current = new Set(results.map((r) => r.id))
    nearEndRef.current = false // после подгрузки можно снова вызвать onReachEnd
  }, [results])

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    setViewportHeight(list.clientHeight)
    const ro = new ResizeObserver(() => setViewportHeight(list.clientHeight))
    ro.observe(list)
    return () => ro.disconnect()
  }, [])

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  useEffect(() => {
    if (!scrollToId) return
    const list = listRef.current
    if (!list) return
    const index = resultsRef.current.findIndex((r) => r.id === scrollToId)
    if (index < 0) return

    const next = Math.max(0, index * ITEM_HEIGHT - (list.clientHeight - ITEM_HEIGHT) / 2)
    list.scrollTop = next
    setFirstVisible(toWindowStart(next))
  }, [scrollToId])

  const onScroll = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      const el = listRef.current
      if (!el) return

      setFirstVisible(toWindowStart(el.scrollTop)) // тот же state -> React пропустит рендер

      const near = el.scrollTop + el.clientHeight >= el.scrollHeight - ITEM_HEIGHT * 8
      if (near && !nearEndRef.current) {
        nearEndRef.current = true
        onReachEndRef.current()
      } else if (!near) {
        nearEndRef.current = false
      }
    })
  }, [])

  const visibleCount = Math.ceil(viewportHeight / ITEM_HEIGHT) + OVERSCAN * 2 + STEP
  const visibleResults = results.slice(firstVisible, firstVisible + visibleCount)
  const removal = removalRef.current
  const seen = seenIdsRef.current!

  return (
    <div
      ref={listRef}
      className="min-h-0 flex-1 overflow-y-auto ml-4 pr-2 mr-2"
      onScroll={onScroll}
    >
      <div className="relative" style={{ height: results.length * ITEM_HEIGHT }}>
        <AnimatePresence initial={false} custom={removal}>
          {visibleResults.map((result, i) => (
            <Row
              key={result.id}
              result={result}
              y={(firstVisible + i) * ITEM_HEIGHT}
              fresh={!seen.has(result.id)}
              removal={removal}
              selected={selectedId === result.id}
              onSelect={onSelect}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
})

function toWindowStart(scrollTop: number) {
  const row = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - OVERSCAN)
  return Math.floor(row / STEP) * STEP
}

export default HistoryResults