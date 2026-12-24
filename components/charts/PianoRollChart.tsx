"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import UplotReact from "uplot-react"
import uPlot from "uplot"
import "uplot/dist/uPlot.min.css"
import type { StreamRawEvent } from "@/stream"
import { ArrowRight } from "lucide-react"
import { createTooltipsPlugin } from "./tooltipsPlugin"

const KEYS = ["k2", "k1"] as const
const COLORS = ["#66aaff", "#ff66aa"]
const PAD_MS = 50
const EPS = 0.5
const EDGE_PAD = 0.01

type Press = { start: number; end: number; eventIndex: number }
type Lane = { presses: Press[]; prefixMaxEnd: Float64Array }
type SyncEcho = { values: Float64Array; indices: Float64Array }

const EMPTY = new Float64Array(0)

function nearestIndex(values: ArrayLike<number>, value: number) {
  let low = 0
  let high = values.length - 1
  while (low < high) {
    const mid = (low + high) >> 1
    if (values[mid] < value) low = mid + 1
    else high = mid
  }
  if (low > 0 && Math.abs(values[low - 1] - value) <= Math.abs(values[low] - value)) {
    return low - 1
  }
  return low
}

export const PianoRollChart = memo(function PianoRollChart({
  events,
}: {
  events: StreamRawEvent[]
}) {
  const [width, setWidth] = useState(0)

  const containerRef = useRef<HTMLDivElement>(null)
  const uRef = useRef<uPlot | null>(null)
  const draggingRef = useRef(false)
  const hoveredRef = useRef<number | null>(null)
  const syncedHoverRef = useRef<number | null>(null)
  const echoRef = useRef<SyncEcho | null>(null)

  const model = useMemo(() => {
    if (!events.length) return null

    const ordered = [...events].sort((a, b) => a.timestamp - b.timestamp)

    const grouped: Record<string, Press[]> = { k1: [], k2: [] }
    let minStart = Infinity
    let maxEnd = -Infinity

    const endPrefix = new Float64Array(ordered.length)
    let endAcc = -Infinity

    ordered.forEach((ev, eventIndex) => {
      const end = ev.timestamp + ev.hold
      endAcc = Math.max(endAcc, end)
      endPrefix[eventIndex] = endAcc

      const lane = ev.key ? grouped[ev.key] : undefined
      if (!lane) return
      lane.push({ start: ev.timestamp, end, eventIndex })
      if (ev.timestamp < minStart) minStart = ev.timestamp
      if (end > maxEnd) maxEnd = end
    })

    if (minStart === Infinity) return null

    const lanes = {} as Record<(typeof KEYS)[number], Lane>
    for (const key of KEYS) {
      const presses = grouped[key]
      const prefixMaxEnd = new Float64Array(presses.length)
      let acc = -Infinity
      for (let i = 0; i < presses.length; i++) {
        acc = Math.max(acc, presses[i].end)
        prefixMaxEnd[i] = acc
      }
      lanes[key] = { presses, prefixMaxEnd }
    }

    const n = Math.max(ordered.length - 1, 0)
    const syncValues = new Float64Array(n)
    const syncIndexValues = new Float64Array(n)
    const syncZoomIndices = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      syncValues[i] = ordered[i + 1].timestamp
      syncIndexValues[i] = i + 1
      syncZoomIndices[i] = i
    }

    const fullRange: [number, number] = [minStart - PAD_MS, maxEnd + PAD_MS]

    return {
      ordered,
      endPrefix,
      lanes,
      fullRange,
      data: [fullRange, [null, null], [null, null]] as unknown as uPlot.AlignedData,
      syncValues,
      syncIndexValues,
      syncZoomIndices,
    }
  }, [events])

  const modelRef = useRef(model)
  modelRef.current = model

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    let rafId = 0
    const update = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const s = getComputedStyle(el)
        setWidth(el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight))
      })
    }

    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
    }
  }, [])

  const options = useMemo<uPlot.Options>(() => {
    let hoverFrame: number | undefined

    const cancelPendingHover = () => {
      if (hoverFrame === undefined) return
      cancelAnimationFrame(hoverFrame)
      hoverFrame = undefined
    }

    const setHover = (u: uPlot, next: number | null) => {
      if (hoveredRef.current === next) return
      hoveredRef.current = next
      u.redraw()
    }

    const findInterval = (time: number) => {
      const list = modelRef.current?.ordered
      if (!list || list.length < 2) return -1

      let lo = 0
      let hi = list.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (list[mid].timestamp <= time) lo = mid + 1
        else hi = mid
      }

      return Math.min(Math.max(lo, 1), list.length - 1)
    }

    const updateHovered = (u: uPlot) => {
      if (draggingRef.current || hoverFrame !== undefined) return

      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = undefined
        if (draggingRef.current) return

        if (syncedHoverRef.current !== null) {
          setHover(u, syncedHoverRef.current)
          return
        }

        const { left, top } = u.cursor
        if (left == null || top == null || left < 0 || top < 0) {
          setHover(u, null)
          return
        }

        const index = findInterval(u.posToVal(left, "x"))
        setHover(u, index < 1 ? null : index)
      })
    }

    const drawLane = (laneKey: (typeof KEYS)[number], color: string) => (u: uPlot, idx: number) => {
      const lane = modelRef.current?.lanes[laneKey]
      if (!lane) return null

      const ctx = u.ctx
      const { left, top: bTop, width: bw, height: bh } = u.bbox
      const hovered = hoveredRef.current

      const y = u.valToPos(idx + 0.35, "y", true)
      const h = u.valToPos(idx - 0.35, "y", true) - y

      const xMin = u.scales.x.min ?? -Infinity
      const xMax = u.scales.x.max ?? Infinity

      let first = 0
      let end = lane.presses.length
      while (first < end) {
        const mid = (first + end) >> 1
        if (lane.prefixMaxEnd[mid] < xMin) first = mid + 1
        else end = mid
      }

      ctx.save()
      ctx.beginPath()
      ctx.rect(left, bTop, bw, bh)
      ctx.clip()
      ctx.fillStyle = color
      ctx.strokeStyle = "white"
      ctx.lineWidth = 2

      for (let i = first; i < lane.presses.length; i++) {
        const p = lane.presses[i]
        if (p.start > xMax) break

        const x1 = u.valToPos(p.start, "x", true)
        const x2 = u.valToPos(p.end, "x", true)
        const w = Math.max(1, x2 - x1)
        const isHovered = hovered !== null && (p.eventIndex === hovered - 1 || p.eventIndex === hovered)

        ctx.globalAlpha = hovered !== null && !isHovered ? 0.45 : 1
        ctx.fillRect(x1, y, w, h)

        if (isHovered) {
          ctx.globalAlpha = 1
          ctx.strokeRect(x1, y, w, h)
        }
      }

      ctx.restore()
      return null
    }

    return {
      width,
      height: 150,
      legend: { show: false },
      cursor: {
        drag: { x: true, y: false, setScale: true },
        points: { show: false },
      },
      hooks: {
        setCursor: [updateHovered],
        init: [
          (u) => {
            const ac = new AbortController()
            const { signal } = ac

            u.over.addEventListener(
              "mousedown",
              () => {
                cancelPendingHover()
                draggingRef.current = true
                setHover(u, null)
              },
              { signal }
            )
            u.over.addEventListener("mouseenter", () => (syncedHoverRef.current = null), { signal })
            u.over.addEventListener(
              "mouseleave",
              () => {
                cancelPendingHover()
                setHover(u, null)
              },
              { signal }
            )
            window.addEventListener("mouseup", () => (draggingRef.current = false), { signal })

            ;(u as any)._cleanup = () => {
              cancelPendingHover()
              ac.abort()
            }
          },
        ],
        destroy: [(u) => (u as any)._cleanup?.()],
      },
      plugins: [
        createTooltipsPlugin(
          ({ x }) => {
            if (draggingRef.current) return null

            const list = modelRef.current?.ordered
            if (!list) return null

            const index = findInterval(x)
            if (index < 1) return null

            const current = list[index]
            const previous = list[index - 1]

            return (
              <div className="w-56 p-1 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.15em] text-foreground/60">
                    Clicks
                  </span>
                  <div className="flex items-center gap-1.5 text-sm font-semibold tabular-nums">
                    <span>{index}</span>
                    <ArrowRight size={12} className="text-muted-foreground/50" />
                    <span>{index + 1}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.15em] text-foreground/60">
                    Time
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {(current.timestamp / 1000).toFixed(2)}
                    <span className="ml-1 text-[10px] font-medium text-muted-foreground">sec</span>
                  </span>
                </div>

                <div className="h-px bg-foreground/10" />

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.15em] text-foreground/60">
                    Difference
                  </span>
                  <span className="text-sm font-bold tabular-nums text-sky-text">
                    {Math.abs(current.timestamp - previous.timestamp).toFixed(0)}
                    <span className="ml-1 text-[10px] font-medium text-sky-text/60">ms</span>
                  </span>
                </div>
              </div>
            )
          },
          {
            allowEmptyY: true,
            syncValues: () => echoRef.current?.values ?? modelRef.current?.syncValues ?? EMPTY,
            syncIndexValues: () => modelRef.current?.syncIndexValues ?? EMPTY,
            syncZoomIndices: () => echoRef.current?.indices ?? modelRef.current?.syncZoomIndices ?? EMPTY,
            onSharedIndex: (index: number | null) => {
              syncedHoverRef.current = index
            },
          }
        ),
      ],
      series: [
        {},
        ...KEYS.map((key, i) => ({
          label: key,
          paths: drawLane(key, COLORS[i]),
          points: { show: false },
        })),
      ],
      axes: [
        { show: false },
        {
          size: 28,
          splits: [1, 2],
          values: [...KEYS],
          stroke: "#71717a",
          grid: { show: false },
        },
      ],
      scales: {
        x: {
          time: false,
          auto: false,

          range: (_u, min, max) => {
            const m = modelRef.current
            if (!m) return [min, max]

            const [fMin, fMax] = m.fullRange
            if (min == null || max == null || min >= max) return [fMin, fMax]

            const sv = m.syncValues
            const n = sv.length
            if (n < 2) return [min, max]

            const lo = nearestIndex(sv, min)
            const hi = nearestIndex(sv, max)

            if (Math.abs(sv[lo] - min) >= EPS || Math.abs(sv[hi] - max) >= EPS) {
              return [min, max]
            }

            if (lo === 0 && hi === n - 1) return [fMin, fMax]

            const left = m.ordered[lo].timestamp
            const right = m.endPrefix[hi + 1]
            const pad = Math.max(right - left, 1) * EDGE_PAD
            const outMin = left - pad
            const outMax = right + pad

            echoRef.current = {
              values: Float64Array.of(outMin, outMax, outMax + 1e9),
              indices: Float64Array.of(lo, hi, n - 1),
            }
            queueMicrotask(() => {
              echoRef.current = null
            })

            return [outMin, outMax]
          },
        },
        y: { auto: false, range: [0.5, 2.5] },
      },
    }
  }, [width])

  return (
    <div
      ref={containerRef}
      className="w-full rounded-xl border border-foreground/10 bg-foreground/5 px-4 overflow-hidden"
      onDoubleClick={() => {
        const m = modelRef.current
        if (m) uRef.current?.setScale("x", { min: m.fullRange[0], max: m.fullRange[1] })
      }}
    >
      {model && width > 0 && (
        <UplotReact
          data={model.data}
          options={options}
          onCreate={(u) => {
            uRef.current = u
          }}
          onDelete={(u) => {
            if (uRef.current === u) uRef.current = null
          }}
        />
      )}
    </div>
  )
})