import uPlot from "uplot"
import { createRoot, type Root } from "react-dom/client"
import { createElement, type ReactNode } from "react"
import { motion } from "motion/react"
import { useStreamStats } from "@/stream"

export type TooltipRenderContext = {
  u: uPlot
  x: number
  y: number
  index: number
}

export type TooltipExit = "fade" | "scale" | "slide" | "pop" | "blur"

const SHOWN: Record<string, string | number> = { opacity: 1, scale: 1, y: 0 }

const EXIT: Record<TooltipExit, Record<string, string | number>> = {
  fade: { opacity: 0 },
  scale: { opacity: 0, scale: 0.92 },
  slide: { opacity: 0, y: 6 },
  pop: { opacity: 0, scale: 0.8 },
  blur: { opacity: 0, scale: 0.97, filter: "blur(6px)" },
}

const isEmpty = (c: ReactNode) => c == null || c === false

type SharedCursor = { source: object; ratio: number; index?: number } | null
const sharedCursorListeners = new Set<(cursor: SharedCursor) => void>()
let sharedCursor: SharedCursor = null
let activeDrag: object | null = null
type SharedZoom = { source: object; start: number; end: number }
const sharedZoomListeners = new Set<(zoom: SharedZoom) => void>()
let sharedZoom: SharedZoom | null = null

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

function publishSharedZoom(zoom: SharedZoom) {
  sharedZoom = zoom
  for (const listener of [...sharedZoomListeners]) listener(zoom)
}

export function hasSharedZoom() {
  return sharedZoom !== null
}

export function clearSharedCursor() {
  publishSharedCursor(null)
}

function publishSharedCursor(cursor: SharedCursor) {
  sharedCursor = cursor
  for (const listener of [...sharedCursorListeners]) listener(cursor)
}

function isSharedTooltipEnabled(check?: () => boolean) {
  if (check?.() === false) return false

  try {
    const saved = localStorage.getItem("settings")
    if (!saved) return true

    const parsed: unknown = JSON.parse(saved)
    if (typeof parsed !== "object" || parsed === null) return true

    const charts = (parsed as Record<string, unknown>).charts
    if (typeof charts !== "object" || charts === null) return true

    return (charts as Record<string, unknown>).sharedTooltip !== false
  } catch {
    return true
  }
}

export function createTooltipsPlugin(
  renderTooltip: (context: TooltipRenderContext) => ReactNode,
  options: {
    allowEmptyY?: boolean
    exit?: TooltipExit
    exitDuration?: number
    syncValues?: () => ArrayLike<number>
    syncIndexValues?: () => ArrayLike<number>
    syncZoomIndices?: () => ArrayLike<number>
    onSharedIndex?: (index: number | null) => void
    isSharedTooltipEnabled?: () => boolean
  } = {},
) {
  const exit = options.exit ?? "scale"
  const exitDuration = options.exitDuration ?? 0.14
  const hideDelay = exitDuration * 1000 + 30

  const shownState = exit === "blur" ? { ...SHOWN, filter: "blur(0px)" } : SHOWN
  const hiddenState = { ...shownState, ...EXIT[exit] }

  let overlay: HTMLElement
  let over: HTMLElement
  let bLeft = 0
  let bTop = 0
  let root: Root
  let lastContent: ReactNode = null
  let lastIndex: number | null | undefined = null
  let lastX: number | null = null
  let cursorFrame: number | undefined
  let positionFrame: number | undefined
  let isPointerOver = false
  let isShown = false
  let hideTimer: number | undefined
  const instance = {}
  let isSynced = false
  let unsubscribe: (() => void) | undefined
  let unsubscribeZoom: (() => void) | undefined
  let dragController: AbortController | undefined
  let fullXRange: { min: number; max: number } | undefined
  let applyingSharedZoom = false
  let isDragging = false
  let lastClientX = 0
  let lastClientY = 0

  function renderAnimated(content: ReactNode, visible: boolean) {
    if (!root) return
    // Нет контента — не рендерим пустую рамку
    if (isEmpty(content)) {
      root.render(null)
      return
    }
    root.render(
      createElement(
        motion.div,
        {
          initial: false,
          animate: visible ? shownState : hiddenState,
          transition: visible
            ? { duration: 0.16, ease: "easeOut" }
            : { duration: exitDuration, ease: "easeIn" },
          style: {
            background: "rgba(27, 18, 27, 0.5)",
            padding: "10px 12px",
            color: "#fff",
            borderRadius: "12px",
            fontSize: "12px",
            fontWeight: 500,
            boxShadow: "0 12px 30px rgba(0, 0, 0, 0.28)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            backdropFilter: "blur(8px)",
          },
        },
        content,
      ),
    )
  }

  function hide() {
    lastIndex = null
    lastX = null
    if (cursorFrame !== undefined) {
      cancelAnimationFrame(cursorFrame)
      cursorFrame = undefined
    }
    if (positionFrame) {
      cancelAnimationFrame(positionFrame)
      positionFrame = undefined
    }
    if (!isShown) return
    isShown = false
    // Анимируем закрытие на последнем валидном контенте
    renderAnimated(lastContent, false)
    if (hideTimer) window.clearTimeout(hideTimer)
    hideTimer = window.setTimeout(() => {
      if (overlay) overlay.style.visibility = "hidden"
    }, hideDelay)
  }

  function syncBounds() {
    const bbox = over.getBoundingClientRect()
    bLeft = bbox.left
    bTop = bbox.top
  }

  function position(left: number, top: number) {
    if (positionFrame) cancelAnimationFrame(positionFrame)
    positionFrame = requestAnimationFrame(() => {
      positionFrame = undefined
      if (!overlay || !isShown) return

      const margin = 12
      const gap = 15
      const sx = window.scrollX
      const sy = window.scrollY
      const cursorX = left + bLeft + sx
      const cursorY = top + bTop + sy
      const w = overlay.offsetWidth
      const h = overlay.offsetHeight

      const minX = sx + margin
      const minY = sy + margin
      const maxX = sx + window.innerWidth - margin - w
      const maxY = sy + window.innerHeight - margin - h

      let x = cursorX + gap
      let y = cursorY + gap
      if (x > maxX) x = cursorX - gap - w
      if (y > maxY) y = cursorY - gap - h

      x = Math.min(Math.max(x, minX), Math.max(minX, maxX))
      y = Math.min(Math.max(y, minY), Math.max(minY, maxY))

      overlay.style.left = `${x}px`
      overlay.style.top = `${y}px`
    })
  }

  function init(u: uPlot) {
    over = u.over
    dragController = new AbortController()
    const { signal } = dragController
    over.addEventListener(
      "mousedown",
      (event) => {
        if (event.button !== 0) return
        isDragging = true
        activeDrag = instance
        lastClientX = event.clientX
        lastClientY = event.clientY
        publishSharedCursor(null)
      },
      { signal },
    )
    window.addEventListener(
      "mousemove",
      (event) => {
        if (!isDragging || (event.target instanceof Node && over.contains(event.target))) return

        const movementX = event.clientX - lastClientX
        const movementY = event.clientY - lastClientY
        lastClientX = event.clientX
        lastClientY = event.clientY
        over.dispatchEvent(
          new MouseEvent("mousemove", {
            bubbles: false,
            clientX: event.clientX,
            clientY: event.clientY,
            movementX,
            movementY,
          }),
        )
      },
      { signal },
    )
    const stopDragging = () => {
      isDragging = false
      if (activeDrag === instance) activeDrag = null
    }
    window.addEventListener("mouseup", stopDragging, { signal })
    window.addEventListener("blur", stopDragging, { signal })

    const initialX = u.data?.[0] as number[] | undefined
    if (initialX && initialX.length > 1) {
      fullXRange = { min: initialX[0], max: initialX[initialX.length - 1] }
    }

    overlay = document.createElement("div")
    overlay.id = "chart-tooltip"
    overlay.className = "chart-tooltip"
    overlay.style.display = "block"
    overlay.style.visibility = "hidden"
    overlay.style.position = "absolute"
    overlay.style.zIndex = "10"
    overlay.style.pointerEvents = "none"
    document.body.appendChild(overlay)
    root = createRoot(overlay)
    root.render(null)

    const receive = (cursor: SharedCursor) => {
      if (cursor?.source === instance) return
      if (activeDrag === instance || (activeDrag !== null && cursor !== null)) return
      if (cursor && !isSharedTooltipEnabled(options.isSharedTooltipEnabled)) return
      isSynced = cursor !== null
      if (!cursor) {
        options.onSharedIndex?.(null)
        hide()
        u.setCursor({ left: -10, top: -10 })
        return
      }
      syncBounds()
      const xValues = options.syncValues?.() ?? (u.data?.[0] as number[] | undefined)
      if (!xValues?.length) {
        options.onSharedIndex?.(null)
        return
      }
      const xScale = u.scales.x
      if (!xScale || xScale.min == null || xScale.max == null) return
      const syncIndices = options.syncIndexValues?.()
      let xValue: number
      if (
        cursor.index !== undefined &&
        syncIndices &&
        syncIndices.length === xValues.length &&
        syncIndices.length > 0
      ) {
        const targetIndex = nearestIndex(syncIndices, cursor.index)
        options.onSharedIndex?.(syncIndices[targetIndex])
        xValue = xValues[targetIndex]
      } else if (xValues.length > 1) {
        const targetIndex = Math.round(
          Math.min(1, Math.max(0, cursor.ratio)) * (xValues.length - 1),
        )
        options.onSharedIndex?.(syncIndices?.[targetIndex] ?? null)
        xValue = xValues[targetIndex]
      } else {
        options.onSharedIndex?.(syncIndices?.[0] ?? null)
        const ratio = Math.min(1, Math.max(0, cursor.ratio))
        xValue = xScale.min + ratio * (xScale.max - xScale.min)
      }
      const left = u.valToPos(xValue, "x")
      const top = u.valToPos((u.scales.y.min! + u.scales.y.max!) / 2, "y")
      u.setCursor({ left, top })
    }
    sharedCursorListeners.add(receive)
    unsubscribe = () => sharedCursorListeners.delete(receive)
    if (sharedCursor) receive(sharedCursor)

    const receiveZoom = (zoom: SharedZoom) => {
      if (zoom.source === instance) return
      const xValues = options.syncValues?.() ?? (u.data?.[0] as ArrayLike<number> | undefined)
      if (!xValues || xValues.length < 2) return
      const configuredIndices = options.syncZoomIndices?.()
      const syncIndices =
        configuredIndices?.length === xValues.length
          ? configuredIndices
          : Array.from({ length: xValues.length }, (_, index) => index)
      const maxSyncIndex = syncIndices[syncIndices.length - 1]
      const lastIndex = xValues.length - 1
      const startIndex = Math.min(
        lastIndex - 1,
        nearestIndex(syncIndices, zoom.start * maxSyncIndex),
      )
      const endIndex = Math.min(
        lastIndex,
        Math.max(startIndex + 1, nearestIndex(syncIndices, zoom.end * maxSyncIndex)),
      )
      const min = xValues[startIndex]
      const max = xValues[endIndex]
      applyingSharedZoom = true
      try {
        u.setScale("x", { min, max })
      } finally {
        applyingSharedZoom = false
      }
    }
    sharedZoomListeners.add(receiveZoom)
    unsubscribeZoom = () => {
      sharedZoomListeners.delete(receiveZoom)
      if (sharedZoomListeners.size === 0) sharedZoom = null
    }
    if (sharedZoom) receiveZoom(sharedZoom)

    over.onmouseenter = () => {
      if (useStreamStats.getState().run?.running) return
      isPointerOver = true
      isSynced = false
    }

    over.onmouseleave = () => {
      isPointerOver = false
      if (!isSynced) {
        publishSharedCursor(null)
        u.setCursor({ left: -10, top: -10 })
      }
      hide()
    }
  }

  function setScale(u: uPlot, scaleKey: string) {
    if (scaleKey !== "x" || applyingSharedZoom) return
    const scale = u.scales.x
    if (scale.min == null || scale.max == null) return
    const xValues = options.syncValues?.() ?? (u.data?.[0] as ArrayLike<number> | undefined)
    if (!xValues || xValues.length < 2) return
    const configuredIndices = options.syncZoomIndices?.()
    const syncIndices =
      configuredIndices?.length === xValues.length
        ? configuredIndices
        : Array.from({ length: xValues.length }, (_, index) => index)
    const maxSyncIndex = syncIndices[syncIndices.length - 1]
    const start = syncIndices[nearestIndex(xValues, scale.min)] / maxSyncIndex
    const end = syncIndices[nearestIndex(xValues, scale.max)] / maxSyncIndex
    publishSharedZoom({ source: instance, start, end })
  }

  function setCursor(u: uPlot) {
    if (!isPointerOver && !isSynced) return
    if (cursorFrame !== undefined) return

    cursorFrame = requestAnimationFrame(() => {
      cursorFrame = undefined
      updateCursor(u)
    })
  }

  function updateCursor(u: uPlot) {
    if (!isPointerOver && !isSynced) return

    if (useStreamStats.getState().run?.running) {
      isShown = false
      if (overlay) overlay.style.visibility = "hidden"
      return
    }

    syncBounds()
    const { left, top, idx } = u.cursor
    const hasIdx = idx !== null && idx !== undefined

    if (left == null || top == null || (!options.allowEmptyY && !hasIdx)) {
      hide()
      return
    }

    // Синхронизированные графики показывают только позицию курсора.
    if (isSynced) {
      lastIndex = null
      lastX = null
      isShown = false
      if (hideTimer) window.clearTimeout(hideTimer)
      if (overlay) overlay.style.visibility = "hidden"
      return
    }

    const xVal =
      options.allowEmptyY || !hasIdx ? u.posToVal(left, "x") : u.data[0][idx as number]
    const yVal = hasIdx ? u.data[1][idx as number] : null

    if (
      activeDrag === null &&
      isPointerOver &&
      !isSynced &&
      isSharedTooltipEnabled(options.isSharedTooltipEnabled)
    ) {
      const xValues = options.syncValues?.() ?? (u.data[0] as number[])
      let ratio: number
      let syncIndex: number | undefined
      if (options.syncValues && xValues.length > 0) {
        const sourceIndex = nearestIndex(xValues, xVal)
        ratio = sourceIndex / Math.max(xValues.length - 1, 1)
        syncIndex = options.syncIndexValues?.()?.[sourceIndex]
      } else if (hasIdx && xValues.length > 1) {
        ratio = (idx as number) / Math.max(xValues.length - 1, 1)
        syncIndex = options.syncIndexValues?.()?.[idx as number]
      } else {
        const scale = u.scales.x
        ratio = (xVal - (scale.min ?? xVal)) / Math.max((scale.max ?? xVal) - (scale.min ?? xVal), 1)
      }
      publishSharedCursor({
        source: instance,
        ratio: Math.min(1, Math.max(0, ratio)),
        index: syncIndex,
      })
    }

    if (!options.allowEmptyY && yVal == null) {
      hide()
      return
    }

    if (lastIndex !== idx || (options.allowEmptyY && lastX !== xVal)) {
      lastIndex = idx
      lastX = xVal
      const content = renderTooltip({ u, x: xVal, y: yVal ?? 0, index: idx ?? -1 })

      if (isEmpty(content)) {
        hide()
        return
      }

      lastContent = content
      isShown = true
      if (hideTimer) window.clearTimeout(hideTimer)
      overlay.style.visibility = "visible"
      renderAnimated(content, true)
    }

    if (isShown) position(left, top)

  }

  function destroy() {
    unsubscribe?.()
    unsubscribeZoom?.()
    dragController?.abort()
    dragController = undefined
    isDragging = false
    if (activeDrag === instance) {
      activeDrag = null
      publishSharedCursor(null)
    }
    if (sharedCursor?.source === instance) publishSharedCursor(null)
    if (cursorFrame !== undefined) cancelAnimationFrame(cursorFrame)
    if (positionFrame) cancelAnimationFrame(positionFrame)
    if (hideTimer) window.clearTimeout(hideTimer)
    const currentOverlay = overlay
    const currentRoot = root

    overlay = undefined as unknown as HTMLElement
    root = undefined as unknown as Root

    if (!currentOverlay?.parentNode) return

    setTimeout(() => {
      currentRoot?.unmount()
      currentOverlay.parentNode?.removeChild(currentOverlay)
    }, 0)
  }

  return {
    hooks: {
      init,
      setCursor,
      setScale,
      destroy,
    },
  }
}
