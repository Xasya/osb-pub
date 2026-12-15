"use client"

import { useEffect, useMemo, useRef, useState, memo } from "react"
import { useInputEngine, useKeyBindings } from "@/stream"

type Tile = {
  code: string
  element: HTMLDivElement
  y: number
  height: number
  startTime: number
  state: "holding" | "releasing"
  velocity: number
}

const PHYSICS = {
  holdSpeed: 300,
  releaseSpeed: 300,
  releaseAccel: 300,
  maxReleaseSpeed: 300,
  minHeight: 4,
  laneGap: 4,
}

const LANE_WIDTH = 48
const LANE_GAP = 8
const STAGE_WIDTH = LANE_WIDTH * 2 + LANE_GAP
const LANE_OFFSET_X = (200 - STAGE_WIDTH) / 2

const MAX_TILES = 100
const SOFT_CAP_TILES = 120
const MIN_SPAWN_INTERVAL_MS = 25

function KeyOverlayInner() {
  const pressedKeys = useInputEngine((s) => s.pressedKeys)
  const { bindings } = useKeyBindings()

  const containerRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)

  const [stageHeight, setStageHeight] = useState(400)

  const tilesRef = useRef<Tile[]>([])
  const pressedRef = useRef<Set<string>>(new Set())
  const spawnTimeRef = useRef<Map<string, number>>(new Map())
  const rafRef = useRef<number | null>(null)
  const baseYRef = useRef(394)

  useEffect(() => {
    baseYRef.current = stageHeight - 6
  }, [stageHeight])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return

      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return
      }

      const codes = [bindings?.k1 || "KeyZ", bindings?.k2 || "KeyX"]

      if (codes.includes(e.code)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }

    window.addEventListener("keydown", handler, { passive: false })
    return () => window.removeEventListener("keydown", handler)
  }, [bindings])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height
      if (h && h > 0) setStageHeight(h)
    })

    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const config = useMemo(
    () => [
      { code: bindings?.k1 || "KeyZ", color: "#ff66aa", x: 0 },
      {
        code: bindings?.k2 || "KeyX",
        color: "#66aaff",
        x: LANE_WIDTH + LANE_GAP,
      },
    ],
    [bindings?.k1, bindings?.k2],
  )

  useEffect(() => {
    const previous = pressedRef.current
    const now = performance.now()

    const toSpawn = config.filter((c) => pressedKeys.has(c.code) && !previous.has(c.code))
    const toRelease = config.filter((c) => !pressedKeys.has(c.code) && previous.has(c.code))

    const layer = layerRef.current
    if (!layer) return

    if (toRelease.length) {
      const releaseSet = new Set(toRelease.map((c) => c.code))
      for (const t of tilesRef.current) {
        if (releaseSet.has(t.code) && t.state === "holding") {
          t.state = "releasing"
          t.velocity = PHYSICS.releaseSpeed
          t.element.style.opacity = "0.6"
        }
      }
    }

    for (const c of toSpawn) {
      const lastSpawn = spawnTimeRef.current.get(c.code) ?? 0
      if (now - lastSpawn < MIN_SPAWN_INTERVAL_MS) continue
      spawnTimeRef.current.set(c.code, now)

      const element = document.createElement("div")
      element.style.position = "absolute"
      element.style.left = `${c.x}px`
      element.style.width = `${LANE_WIDTH}px`
      element.style.height = `${PHYSICS.minHeight}px`
      element.style.backgroundColor = c.color
      element.style.borderRadius = "6px"
      element.style.opacity = "0.85"
      layer.appendChild(element)

      tilesRef.current.push({
        code: c.code,
        element,
        y: baseYRef.current,
        height: PHYSICS.minHeight,
        startTime: now,
        state: "holding",
        velocity: 0,
      })
    }

    if (toSpawn.length > 0 && rafRef.current === null) {
      let last = performance.now()
      let frame = 0
      const loop = (now: number) => {
        const dt = (now - last) / 1000
        last = now
        frame++

        const tiles = tilesRef.current
        const layer = layerRef.current
        if (!layer) {
          rafRef.current = null
          return
        }

        const writeDom = tiles.length <= SOFT_CAP_TILES || frame % 2 === 0

        let write = 0
        for (let i = 0; i < tiles.length; i++) {
          const t = tiles[i]

          if (t.state === "holding") {
            const duration = (now - t.startTime) / 1000
            const height = Math.max(PHYSICS.minHeight, duration * PHYSICS.holdSpeed)

            t.height = height
            t.y = baseYRef.current - height - PHYSICS.laneGap
            if (writeDom) {
              t.element.style.height = `${height}px`
              t.element.style.transform = `translateY(${t.y}px)`
            }
          } else if (t.state === "releasing") {
            t.velocity = Math.min(t.velocity + PHYSICS.releaseAccel * dt, PHYSICS.maxReleaseSpeed)

            t.y -= t.velocity * dt
            if (writeDom) {
              t.element.style.transform = `translateY(${t.y}px)`
            }
          }

          if (t.y + t.height < 0) {
            t.element.remove()
          } else {
            tiles[write++] = t
          }
        }
        tiles.length = write

        if (tiles.length > MAX_TILES) {
          const overflow = tiles.length - MAX_TILES
          for (let i = 0; i < overflow; i++) {
            tiles[i].element.remove()
          }
          tiles.splice(0, overflow)
        }

        if (tiles.length > 0) {
          rafRef.current = requestAnimationFrame(loop)
        } else {
          rafRef.current = null
        }
      }
      rafRef.current = requestAnimationFrame(loop)
    }

    pressedRef.current = new Set(pressedKeys)
  }, [pressedKeys, config])

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
      }
      rafRef.current = null
      for (const tile of tilesRef.current) tile.element.remove()
      tilesRef.current = []
      pressedRef.current = new Set()
    }
  }, [])

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed left-0 top-0 z-0 w-50"
      style={{ bottom: "74px" }}
    >
      <div
        ref={layerRef}
        style={{
          position: "absolute",
          left: LANE_OFFSET_X,
          top: 0,
          width: STAGE_WIDTH,
          height: stageHeight,
        }}
      />
    </div>
  )
}

export default memo(KeyOverlayInner)
