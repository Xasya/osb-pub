import { ImageResponse } from "next/og"

import { calculateResultMetrics } from "@/stream/core/analysis"
import { buildPointsFromEvents } from "@/stream/core/metrics"
import { resolveShare, SHARE_PARAM } from "@/stream/share"
import type { StreamResult } from "@/stream/core/types"
import { formatDate } from "@/components/history/format"

export const dynamic = "force-dynamic"

const BG = "#0a0a0f"
const PINK = "#E66E96"
const BLUE = "#4679AD"
const MAX_PAYLOAD_LENGTH = 100_000
const WORKER_TIMEOUT_MS = 5_000

const GRADIENT = `linear-gradient(90deg, ${PINK}, ${BLUE})`

type OgFont = {
  name: string
  data: ArrayBuffer
  weight: 400
  style: "normal"
}

let fontsPromise: Promise<OgFont[]> | null = null

const FONT_PRIMARY_URL = "https://r2.kyaru.cc/fonts/Torus/Torus-Regular-ss01.otf"
const FONT_FALLBACK_URL =
  "https://cdn.jsdelivr.net/fontsource/fonts/quicksand@latest/latin-500-normal.woff"
const FONT_FAMILY = "Torus, Quicksand"

async function fetchFont(url: string, name: string): Promise<OgFont | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(WORKER_TIMEOUT_MS) })
    if (!res.ok) return null
    return { name, data: await res.arrayBuffer(), weight: 400, style: "normal" }
  } catch {
    return null
  }
}

function loadFonts(): Promise<OgFont[]> {
  if (!fontsPromise) {
    fontsPromise = Promise.all([
      fetchFont(FONT_PRIMARY_URL, "Torus"),
      fetchFont(FONT_FALLBACK_URL, "Quicksand"),
    ]).then((list) => {
      const fonts = list.filter((f): f is OgFont => f !== null)
      if (fonts.length < list.length) fontsPromise = null
      return fonts
    })
  }
  return fontsPromise
}

function Backdrop() {
  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        display: "flex",
        backgroundImage: [
          "radial-gradient(circle at 0% 0%, rgba(230,110,150,0.30), rgba(230,110,150,0) 55%)",
          "radial-gradient(circle at 100% 100%, rgba(70,121,173,0.32), rgba(70,121,173,0) 55%)",
          "radial-gradient(circle at 75% 15%, rgba(70,121,173,0.10), rgba(70,121,173,0) 45%)",
        ].join(", "),
      }}
    />
  )
}

const AXIS_W = 56
const AXIS_GAP = 12
const AXIS_LABEL_H = 20
const AXIS_LABEL_W = 64
const AXIS_FONT_SIZE = 16
const AXIS_COLOR = "rgba(255,255,255,0.45)"

const CONTENT_W = 1200 - 2 * 48 // 3rem horizontal padding
const CHART_W = CONTENT_W - AXIS_W - AXIS_GAP
const CHART_H = 370
const CHART_PAD_X = 8
const CHART_PAD_Y = 18
const X_TICK_COUNT = 6
const MAX_CHART_POINTS = 600
const MAX_MARKERS = 40

function buildChartPath(points: { x: number; y: number }[]) {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")
}

function niceStep(range: number, targetCount: number) {
  const raw = range / targetCount
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const normalized = raw / magnitude
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  return step * magnitude
}

function BpmChart({ result }: { result: StreamResult }) {
  const rawPoints = buildPointsFromEvents(result.events)

  const stride = Math.max(1, Math.ceil(rawPoints.length / MAX_CHART_POINTS))
  const sampled = rawPoints.filter((_, i) => i % stride === 0 || i === rawPoints.length - 1)

  const lastTime = sampled[sampled.length - 1]?.time ?? 0
  const xMax = Math.max(lastTime, 0.001) * 1.01
  const xDomain = Math.max(lastTime, 0.001)
  let yMin = Infinity
  let yMax = -Infinity
  for (const p of sampled) {
    if (p.bpm < yMin) yMin = p.bpm
    if (p.bpm > yMax) yMax = p.bpm
  }
  if (!Number.isFinite(yMin)) {
    yMin = 0
    yMax = 0
  }
  const yPad = Math.max((yMax - yMin) * 0.12, 4)
  yMin = Math.max(0, yMin - yPad)
  yMax = yMax + yPad
  const ySpan = Math.max(yMax - yMin, 1)

  const toX = (t: number) => CHART_PAD_X + (t / xMax) * (CHART_W - CHART_PAD_X * 2)
  const toY = (bpm: number) => CHART_PAD_Y + (1 - (bpm - yMin) / ySpan) * (CHART_H - CHART_PAD_Y * 2)

  const coords = sampled.map((p) => ({ x: toX(p.time), y: toY(p.bpm) }))
  const linePath =
    coords.length > 1
      ? buildChartPath(coords)
      : coords.length === 1
        ? `M${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)} L${(coords[0].x + 1).toFixed(1)} ${coords[0].y.toFixed(1)}`
        : `M${CHART_PAD_X} ${CHART_H / 2} L${CHART_W - CHART_PAD_X} ${CHART_H / 2}`

  const areaPath = `${linePath} L${(coords.length ? coords[coords.length - 1].x : CHART_W - CHART_PAD_X).toFixed(1)} ${CHART_H - CHART_PAD_Y} L${(coords.length ? coords[0].x : CHART_PAD_X).toFixed(1)} ${CHART_H - CHART_PAD_Y} Z`

  const yStep = niceStep(ySpan, 4)
  const yTicks: { y: number; label: string }[] = []
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax + 1e-9; v += yStep) {
    yTicks.push({ y: toY(v), label: `${Math.round(v)}` })
  }
  if (yTicks.length < 2) {
    yTicks.push({ y: toY(yMin), label: `${Math.round(yMin)}` })
    yTicks.push({ y: toY(yMax), label: `${Math.round(yMax)}` })
  }

  const xTicks: { x: number; label: string }[] =
    xDomain > 0.01
      ? Array.from({ length: X_TICK_COUNT }, (_, i) => {
        const t = (i / (X_TICK_COUNT - 1)) * xDomain
        return { x: toX(t), label: `${t.toFixed(1)}s` }
      })
      : [{ x: toX(0), label: "0.0s" }]

  const markers = sampled
    .filter((p) => p.isRepeated)
    .slice(0, MAX_MARKERS)
    .map((p) => ({ cx: toX(p.time), cy: toY(p.bpm) }))

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: AXIS_W + AXIS_GAP + CHART_W,
      }}
    >
      <div style={{ display: "flex" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: AXIS_W,
            height: CHART_H,
            marginRight: AXIS_GAP,
          }}
        >
          {(() => {
            let cursor = 0
            return [...yTicks].reverse().map((tick, i) => {
              const top = tick.y - AXIS_LABEL_H / 2
              const spacer = Math.max(0, top - cursor)
              cursor = top + AXIS_LABEL_H
              return (
                <div
                  key={i}
                  style={{ display: "flex", flexDirection: "column", flexShrink: 0 }}
                >
                  <div style={{ height: spacer }} />
                  <div
                    style={{
                      height: AXIS_LABEL_H,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      fontSize: AXIS_FONT_SIZE,
                      color: AXIS_COLOR,
                    }}
                  >
                    {tick.label}
                  </div>
                </div>
              )
            })
          })()}
        </div>
        <svg width={CHART_W} height={CHART_H} viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
          <defs>
            <linearGradient id="bpmArea" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={PINK} stopOpacity="0.28" />
              <stop offset="100%" stopColor={BLUE} stopOpacity="0.28" />
            </linearGradient>
          </defs>
          {yTicks.map((tick) => (
            <line
              key={tick.y}
              x1={CHART_PAD_X}
              y1={tick.y}
              x2={CHART_W - CHART_PAD_X}
              y2={tick.y}
              stroke="rgba(255,255,255,0.08)"
              strokeDasharray="4 6"
            />
          ))}
          <path d={areaPath} fill="url(#bpmArea)" />
          <path
            d={linePath}
            fill="none"
            stroke="#ec5fac"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {markers.map((m, i) => (
            <circle
              key={i}
              cx={m.cx}
              cy={m.cy}
              r="6"
              fill="#fff"
              stroke="#ec5fac"
              strokeWidth="3"
            />
          ))}
        </svg>
      </div>
      <div
        style={{
          display: "flex",
          marginLeft: AXIS_W + AXIS_GAP,
          marginTop: 8,
          height: AXIS_LABEL_H,
        }}
      >
        {(() => {
          let cursor = 0
          return xTicks.map((tick, i) => {
            const left = tick.x - AXIS_LABEL_W / 2
            const spacer = Math.max(0, left - cursor)
            cursor = left + AXIS_LABEL_W
            return (
              <div
                key={i}
                style={{ display: "flex", height: AXIS_LABEL_H, flexShrink: 0 }}
              >
                <div style={{ width: spacer }} />
                <div
                  style={{
                    width: AXIS_LABEL_W,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: AXIS_FONT_SIZE,
                    color: AXIS_COLOR,
                  }}
                >
                  {tick.label}
                </div>
              </div>
            )
          })
        })()}
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  color,
}: {
  label: string
  value: string
  color?: string
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 8,
      }}
    >
      <div
        style={{
          fontSize: 18,
          fontWeight: 600,
          letterSpacing: 3,
          textTransform: "uppercase",
          color: "rgba(255,255,255,0.4)",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 52,
          fontWeight: 700,
          lineHeight: 1,
          color: color ?? "rgba(255,255,255,0.9)",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </div>
    </div>
  )
}

function ResultImage({ result }: { result: StreamResult }) {
  const metrics = calculateResultMetrics(result)
  const duration = result.duration || 0

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "1.5rem 3rem",
        background: BG,
        position: "relative",
        fontFamily: FONT_FAMILY,
      }}
    >
      <Backdrop />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 56,
          }}
        >
          <Stat label="TIME" value={`${duration}'s`} />
          <Stat label="TAPS" value={String(result.events.length)} />
          <Stat label="BPM" value={metrics.bpm.toFixed(2)} color="#f472b6" />
          <Stat label="UR" value={metrics.unstableRate.toFixed(2)} color="#fef08a" />
        </div>
        <span
          style={{
            color: "rgba(255,255,255,0.55)",
            fontSize: 14,
            letterSpacing: "0.04em",
          }}
        >
          {formatDate(result.date)}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 24,
          width: AXIS_W + AXIS_GAP + CHART_W,
        }}
      >
        <BpmChart result={result} />
      </div>
    </div>
  )
}

function ImageWithoutCode() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: BG,
        position: "relative",
        fontFamily: FONT_FAMILY,
      }}
    >
      <Backdrop />
      <div style={{ display: "flex", alignItems: "center", fontSize: 92 }}>
        <span style={{ color: "#fff" }}>osu!</span>
        <span style={{ color: PINK, marginLeft: 24 }}>stream</span>
        <span style={{ color: "#fff", marginLeft: 24 }}>benchmark</span>
      </div>
      <div
        style={{
          display: "flex",
          width: 160,
          height: 6,
          borderRadius: 999,
          marginTop: 30,
          backgroundImage: GRADIENT,
        }}
      />
    </div>
  )
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const raw = searchParams.get(SHARE_PARAM)

  const fontsPromiseLocal = loadFonts()

  let result: StreamResult | null = null
  if (raw && raw.length <= MAX_PAYLOAD_LENGTH) {
    const signal =
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(WORKER_TIMEOUT_MS)
        : undefined
    result = await resolveShare(raw, signal).catch(() => null)
  }

  const fonts = await fontsPromiseLocal

  const response = new ImageResponse(
    result ? <ResultImage result={result} /> : <ImageWithoutCode />,
    {
      width: 1200,
      height: 630,
      ...(fonts.length ? { fonts } : {}),
    },
  )

  response.headers.set(
    "Cache-Control",
    result
      ? "public, max-age=86400, s-maxage=31536000, immutable"
      : "public, max-age=60, s-maxage=300",
  )

  return response
}