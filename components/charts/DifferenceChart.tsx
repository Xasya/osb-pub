"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import UplotReact from "uplot-react"
import "uplot/dist/uPlot.min.css"
import type { StreamPoint } from "@/stream"
import { ArrowRight } from "lucide-react"
import { createTooltipsPlugin } from "./tooltipsPlugin"
import { ChartContainer, ChartContainerEmpty } from "./ChartContainer"

const POINT_COLOR = "#38bdf8"
const CHART_HEIGHT = 260

export const DifferenceChart = memo(function ScatterChart({ points }: { points: StreamPoint[] }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const section = host.parentElement
    if (!section) return

    let rafId: number | undefined

    const updateWidth = () => {
      if (rafId) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const style = getComputedStyle(section)
        const newWidth =
          section.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)

        setWidth(Math.max(newWidth, 0))
      })
    }

    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(section)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [])

  const scatterX = useMemo<Float64Array>(
    () => new Float64Array(points.map((_, index) => index + 1)),
    [points],
  )

  const data = useMemo<[Float64Array, Float64Array] | null>(() => {
    if (!points.length) return null
    return [scatterX, new Float64Array(points.map((point) => point.interval))]
  }, [points, scatterX])

  const pointsRef = useRef(points)
  pointsRef.current = points

  const syncZoomIndices = useMemo(() => {
    const indices = new Float64Array(points.length)
    for (let index = 0; index < indices.length; index++) indices[index] = index
    return indices
  }, [points])
  const syncZoomIndicesRef = useRef(syncZoomIndices)
  syncZoomIndicesRef.current = syncZoomIndices

  const plugins = useMemo(
    () => [
      createTooltipsPlugin(
        ({ x, index }) => {
          const point = pointsRef.current[index]
          if (!point) return null
          const clickNum = Math.round(x)
          return (
            <div className="w-56 p-1 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.15em] text-foreground/60">
                  Clicks
                </span>

                <div className="flex items-center gap-1.5 text-sm font-semibold tabular-nums">
                  <span>{clickNum}</span>
                  <ArrowRight size={12} className="text-muted-foreground/50" />
                  <span>{clickNum + 1}</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.15em] text-foreground/60">
                  Time
                </span>

                <span className="text-sm font-semibold tabular-nums">
                  {(point.current.timestamp / 1000).toFixed(2)}
                  <span className="ml-1 text-[10px] font-medium text-muted-foreground">sec</span>
                </span>
              </div>

              <div className="h-px bg-accent-foreground/10" />

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.15em] text-foreground/60">
                  Difference
                </span>

                <span className="text-sm font-bold tabular-nums text-sky-300">
                  {Math.abs(point.current.timestamp - point.previous.timestamp).toFixed(0)}
                  <span className="ml-1 text-[10px] font-medium text-sky-300/60">ms</span>
                </span>
              </div>
            </div>
          )
        },
        {
          syncZoomIndices: () => syncZoomIndicesRef.current,
        },
      ),
    ],
    [pointsRef, syncZoomIndicesRef],
  )

  const options = useMemo(
    () => ({
      width,
      height: CHART_HEIGHT,
      padding: [20, 8, 0, 0] as [number, number, number, number],
      legend: { show: false },
      cursor: { drag: { x: true, y: false } },
      plugins,
      series: [
        {},
        {
          stroke: POINT_COLOR,
          width: 1,
        },
      ],
      axes: [
        {
          stroke: "#71717a",
          grid: {
            stroke: "rgba(255,255,255,.08)",
            dash: [4, 4],
          },
          values: (_: unknown, splits: number[]) =>
            splits.map((value) => {
              const clickNum = Math.round(value)
              return `${clickNum - 1}-${clickNum}`
            }),
        },
        {
          stroke: "#71717a",
          grid: { show: false },
          values: (_: unknown, splits: number[]) => splits.map((value) => `${Math.round(value)}`),
        },
      ],
      scales: {
        x: { time: false, auto: true },
        y: { auto: true },
      },
    }),
    [plugins, width],
  )

  return (
    <ChartContainer title="Difference b/w Two Consecutive Clicks">
      <div ref={hostRef} className="w-full flex-1 min-w-0 overflow-hidden">
        {width > 0 && data ? (
          <UplotReact data={data} options={options} />
        ) : (
          <ChartContainerEmpty />
        )}
      </div>
    </ChartContainer>
  )
})
