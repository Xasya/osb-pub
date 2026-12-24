"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import UplotReact from "uplot-react"
import "uplot/dist/uPlot.min.css"
import type { StreamPoint, StreamRawEvent } from "@/stream"
import {
  ROLLING_WINDOW_SIZE,
  type RollingMetricPoint,
  type UnstableRatePoint,
} from "@/stream/core/metrics"
import { createTooltipsPlugin } from "./tooltipsPlugin"
import { ChartContainer, ChartContainerEmpty } from "./ChartContainer"
import uPlot from "uplot"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ArrowRight, HelpCircleIcon } from "lucide-react"
import { useSettings } from "@/providers/settings-provider"

const LINE_COLOR = "#ec5fac"
const CHART_HEIGHT = 260

type ChartMode = "regular" | "rolling"

function formatTime(value: number) {
  return `${value.toFixed(1)}s`
}

function ChartModeTabs({
  value,
  onChange,
  label,
}: {
  value: ChartMode
  onChange: (mode: ChartMode) => void
  label: string
}) {
  return (
    <div
      className="inline-flex shrink-0 rounded-md bg-foreground/10 p-0.5"
      role="tablist"
      aria-label={label}
    >
      {(["regular", "rolling"] as const).map((mode) => {
        const button = (
          <button
            type="button"
            role="tab"
            aria-selected={value === mode}
            onClick={() => onChange(mode)}
            className={`flex items-center rounded-sm px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${value === mode
              ? "bg-accent/15 text-accent-foreground"
              : "text-foreground/50 hover:bg-foreground/5 hover:text-foreground/90"
              }`}
          >
            <span className="relative bottom-px">{mode}</span>
            {mode === "rolling" && <HelpCircleIcon size={12} className="relative ml-1" />}
          </button>
        )

        if (mode !== "rolling") return <span key={mode}>{button}</span>

        return (
          <Tooltip key={mode} delayDuration={750}>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="bottom" align="end" sideOffset={10}>
              Rolling BPM uses a moving window of the last {ROLLING_WINDOW_SIZE} intervals.
            </TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}

function ChartTooltip({
  events,
  point,
  time,
  bpmValue,
  urValue,
}: {
  events: StreamRawEvent[]
  point: StreamPoint
  time: number
  bpmValue: number | null
  urValue: number | null
}) {
  const { current, previous } = point
  const selectedTimestamp = current.timestamp
  const windowPadding = 150
  const windowStart = Math.min(previous.timestamp, current.timestamp) - windowPadding
  const windowEnd = Math.max(previous.timestamp, current.timestamp) + windowPadding
  const windowSize = Math.max(windowEnd - windowStart, 1)
  const selectedPosition = ((selectedTimestamp - windowStart) / windowSize) * 220
  const differenceClicks = new Set([previous, current])
  const clickIndex = events.findIndex((event) => event.timestamp >= selectedTimestamp)

  const pressSegments = (key: string) => {
    const segments: { start: number; end: number; isDifference: boolean }[] = []

    for (const event of events) {
      if (event.key !== key) continue

      const start = Math.max(event.timestamp, windowStart)
      const end = Math.min(event.timestamp + event.hold, windowEnd)
      if (end <= windowStart || start >= windowEnd) continue

      segments.push({
        start,
        end,
        isDifference: differenceClicks.has(event),
      })
    }

    return segments
  }

  const renderLane = (key: string, lane: number, color: string) =>
    pressSegments(key).map((segment, segmentIndex) => (
      <rect
        key={`${key}-${segmentIndex}`}
        x={((segment.start - windowStart) / windowSize) * 220}
        y={lane * 18 + 5}
        width={Math.max(2, ((segment.end - segment.start) / windowSize) * 220)}
        height={12}
        rx={3}
        fill={color}
        opacity={segment.isDifference ? 1 : 0.45}
        stroke={segment.isDifference ? "white" : "none"}
        strokeWidth={segment.isDifference ? 1.5 : 0}
      />
    ))

  return (
    <div className="w-80 space-y-2">
      <div className="flex items-center font-bold justify-between border-b border-foreground/10 pb-2.5">
        <p className="text-xs uppercase tracking-wider">Clicks</p>
        <span className="flex items-center text-sm font-semibold text-foreground">
          {clickIndex}
          <span className="mx-1 text-foreground/60"><ArrowRight size={12} /></span>
          {clickIndex + 1}
        </span>

        <span className="font-mono text-sm tabular-nums text-foreground">
          {time.toFixed(2)}
          <span className="ml-1 text-xs text-foreground/35">sec</span>
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-md bg-foreground/10 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-foreground/40">BPM</div>
          <div className="text-lg font-semibold text-accent">
            {bpmValue === null ? "—" : bpmValue.toFixed(1)}
          </div>
        </div>
        <div className="rounded-md bg-foreground/10 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-foreground/40">UR</div>
          <div className="text-lg font-semibold text-yellow-text">
            {urValue === null ? "—" : urValue.toFixed(0)}
            {urValue === null ? null : <span className="ml-0.5 text-[10px] text-foreground/50">ms</span>}
          </div>
        </div>
        <div className="rounded-md bg-foreground/10 px-2 py-1.5">
          <div className="text-[9px] uppercase tracking-wider text-foreground/40">Difference</div>
          <div className="text-lg font-semibold text-sky-text">
            {point.interval.toFixed(0)}
            <span className="ml-0.5 text-[10px] text-foreground/50">ms</span>
          </div>
        </div>
      </div>

      <svg
        className="h-auto w-full overflow-hidden rounded-md"
        viewBox="0 0 220 40"
        role="img"
        aria-label="Piano Roll"
      >
        <rect width="220" height="40" rx="4" fill="var(--foreground)" fillOpacity=".08" />
        {Array.from({ length: 12 }).map((_, lineIndex) => (
          <line
            key={lineIndex}
            x1={lineIndex * 22}
            y1={0}
            x2={lineIndex * 22}
            y2={40}
            stroke="var(--foreground)" strokeOpacity=".08"
          />
        ))}
        {renderLane("k1", 0, "#ff66aa")}
        {renderLane("k2", 1, "#66aaff")}
        <line
          x1={selectedPosition}
          y1="0"
          x2={selectedPosition}
          y2="40"
          stroke="white"
          strokeOpacity={0.65}
        />
        <text x="6" y="14" fontSize="9" fill="#ff66aa">
          K1
        </text>
        <text x="6" y="32" fontSize="9" fill="#66aaff">
          K2
        </text>
      </svg>
    </div>
  )
}

export const BpmLineChart = memo(function BpmLineChart({
  points,
  events,
  rollingPoints,
  regularUrPoints,
}: {
  points: StreamPoint[]
  events: StreamRawEvent[]
  rollingPoints: RollingMetricPoint[]
  regularUrPoints: UnstableRatePoint[]
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const { settings, updateSettings } = useSettings()

  const [mode, setMode] = useState<ChartMode>(settings.charts.bpmMode ?? "regular")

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

  const [lastPoints, setLastPoints] = useState<StreamPoint[]>([])

  useEffect(() => {
    if (points.length) {
      setLastPoints(points)
    }
  }, [points])

  const displayPoints = points.length ? points : lastPoints
  const chartPoints = mode === "regular" ? displayPoints : rollingPoints
  const repeatedDisplayPoints = useMemo(
    () => displayPoints.filter((point) => point.isRepeated),
    [displayPoints],
  )
  const repeatedPoints = useMemo(() => {
    if (mode === "regular" || repeatedDisplayPoints.length === 0) {
      return repeatedDisplayPoints
    }

    const rollingByTime = new Map<number, RollingMetricPoint>()
    for (const point of rollingPoints) {
      if (!rollingByTime.has(point.time)) rollingByTime.set(point.time, point)
    }

    const matchedPoints: RollingMetricPoint[] = []
    for (const point of repeatedDisplayPoints) {
      const rollingPoint = rollingByTime.get(point.time)
      if (rollingPoint) matchedPoints.push(rollingPoint)
    }
    return matchedPoints
  }, [mode, repeatedDisplayPoints, rollingPoints])
  const syncValues = useMemo(() => {
    const values = new Float64Array(chartPoints.length)
    for (let index = 0; index < chartPoints.length; index++) {
      values[index] = chartPoints[index].time
    }
    return values
  }, [chartPoints])
  const syncIndexValues = useMemo(() => {
    const values = new Float64Array(chartPoints.length)
    const offset = mode === "rolling" ? 2 : 1
    for (let index = 0; index < values.length; index++) values[index] = index + offset
    return values
  }, [chartPoints.length, mode])
  const syncZoomIndices = useMemo(() => {
    const values = new Float64Array(chartPoints.length)
    const offset = mode === "rolling" ? 1 : 0
    for (let index = 0; index < values.length; index++) values[index] = index + offset
    return values
  }, [chartPoints.length, mode])
  const latestChartState = useRef({
    displayPoints,
    events,
    mode,
    repeatedPoints,
    regularUrPoints,
    rollingPoints,
    syncValues,
    syncIndexValues,
    syncZoomIndices,
  })
  latestChartState.current = {
    displayPoints,
    events,
    mode,
    repeatedPoints,
    regularUrPoints,
    rollingPoints,
    syncValues,
    syncIndexValues,
    syncZoomIndices,
  }

  const data = useMemo(() => {
    if (!chartPoints.length) return null

    const times = new Float64Array(chartPoints.length)
    const bpmValues = new Float64Array(chartPoints.length)
    for (let index = 0; index < chartPoints.length; index++) {
      times[index] = chartPoints[index].time
      bpmValues[index] = chartPoints[index].bpm
    }
    return [times, bpmValues]
  }, [chartPoints])

  const options = useMemo(
    () => ({
      width,
      height: CHART_HEIGHT,

      legend: {
        show: false,
      },

      cursor: {
        drag: {
          x: true,
          y: false,
          setScale: true,
        },
      },

      plugins: [
        createTooltipsPlugin(
          ({ x: time, y: bpm, index }) => {
            const {
              displayPoints,
              events,
              mode,
              regularUrPoints,
              rollingPoints,
            } = latestChartState.current
            const pointIndex = mode === "rolling" ? index + 1 : index
            const selectedPoint = displayPoints[pointIndex]
            if (!selectedPoint) return null
            const urValue =
              mode === "rolling"
                ? rollingPoints[index]?.unstableRate ?? null
                : regularUrPoints[pointIndex - 1]?.unstableRate ?? null

            return (
              <ChartTooltip
                events={events}
                point={selectedPoint}
                time={time}
                bpmValue={bpm}
                urValue={urValue}
              />
            )
          },
          {
            syncValues: () => latestChartState.current.syncValues,
            syncIndexValues: () => latestChartState.current.syncIndexValues,
            syncZoomIndices: () => latestChartState.current.syncZoomIndices,
          },
        ),
        {
          hooks: {
            draw: (u: uPlot) => {
              for (const point of latestChartState.current.repeatedPoints) {
                const cx = u.valToPos(point.time, "x", true)
                const cy = u.valToPos(point.bpm, "y", true)

                const size = 10
                const strokeWidth = 2

                u.ctx.beginPath()
                u.ctx.arc(cx, cy, size, 0, 2 * Math.PI)
                u.ctx.fillStyle = "#fff"
                // u.ctx.fill()
                u.ctx.strokeStyle = LINE_COLOR
                u.ctx.lineWidth = strokeWidth
                u.ctx.stroke()
              }
            },
          },
        },
      ],

      scales: {
        x: {
          time: false,
        },
        y: {
          auto: true,
        },
      },

      series: [
        {},
        {
          stroke: LINE_COLOR,
          width: 1,
        },
      ],

      axes: [
        {
          stroke: "#71717a",
          grid: {
            show: false,
          },
          values: (_: any, splits: any) => splits.map(formatTime),
          size: 28,
        },
        {
          stroke: "#71717a",
          grid: {
            stroke: "rgba(150,150,150,.25)",
            dash: [4, 4],
          },
          values: (_: any, splits: any) => splits.map((v: any) => `${Math.round(v)}`),
          size: 44,
        },
      ],
    }),
    [width],
  )

  return (
    <ChartContainer
      title="BPM"
      headerAction={
        <ChartModeTabs
          value={mode}
          onChange={(next) => {
            setMode(next)
            updateSettings({ charts: { bpmMode: next } })
          }}
          label="BPM chart mode"
        />
      }
    >
      <div ref={hostRef} className="w-full flex-1 overflow-hidden">
        {width > 0 && data ? (
          <UplotReact options={{ ...options, width }} data={data} resetScales={false} />
        ) : (
          <ChartContainerEmpty />
        )}
      </div>
    </ChartContainer>
  )
})
