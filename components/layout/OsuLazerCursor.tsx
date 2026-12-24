"use client"

import { useRef, useState, useEffect } from "react"
import { motion, useMotionValue } from "motion/react"
import { useSettings } from "@/providers/settings-provider"

interface OsuCursorProps {
  showDebug?: boolean
}

type DragRotationState = "NotDragging" | "DragStarted" | "Rotating"

export default function OsuCursor({ showDebug = false }: OsuCursorProps) {
  const { settings } = useSettings()
  const cursorRef = useRef<SVGSVGElement>(null)
  const [mounted, setMounted] = useState(false)

  const cursorX = useMotionValue(0)
  const cursorY = useMotionValue(0)
  const [isMouseDown, setIsMouseDown] = useState(false)
  const [dragRotationState, setDragRotationState] = useState<DragRotationState>("NotDragging")
  const [rotationCenter, setRotationCenter] = useState({ x: 0, y: 0 })
  const [rotation, setRotation] = useState(0)
  const [previousRotation, setPreviousRotation] = useState(0)
  const [scale, setScale] = useState(1)
  const [distance, setDistance] = useState(0)
  const [isCursorOnPage, setIsCursorOnPage] = useState(false)
  const cursorTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  const DRAG_START_THRESHOLD = 10
  const FLOATING_THRESHOLD = 60
  const DRAG_SCROLL_CLICK_THRESHOLD = 6

  const dragRotationStateRef = useRef<DragRotationState>("NotDragging")
  const rotationCenterRef = useRef({ x: 0, y: 0 })
  const rotationRef = useRef(0)
  const isMouseDownRef = useRef(false)
  const pendingRotationRef = useRef(0)
  const rotationFrameRef = useRef<number | null>(null)
  const dragScrollTargetRef = useRef<HTMLElement | null>(null)
  const dragScrollPositionRef = useRef({ x: 0, y: 0 })
  const dragScrollVelocityRef = useRef({ x: 0, y: 0 })
  const dragScrollDistanceRef = useRef(0)
  const dragScrollTimeRef = useRef(0)
  const isDragScrollingRef = useRef(false)
  const scrollInertiaFrameRef = useRef<number | null>(null)
  const suppressClickRef = useRef(false)
  const suppressClickTimeoutRef = useRef<number | null>(null)

  useEffect(() => {
    dragRotationStateRef.current = dragRotationState
  }, [dragRotationState])

  useEffect(() => {
    rotationCenterRef.current = rotationCenter
  }, [rotationCenter])

  useEffect(() => {
    isMouseDownRef.current = isMouseDown
  }, [isMouseDown])

  useEffect(() => {
    if (!settings.cursor.visible) return

    const previousBodyCursor = document.body.style.cursor
    document.body.style.cursor = "none"
    const cursorStyle = document.createElement("style")
    cursorStyle.textContent = /* css */ `
      &, * {
        cursor: none;
      }
    `
    document.head.appendChild(cursorStyle)

    const selectionStyle = document.createElement("style")
    const updateTextSelection = (allowSelection: boolean) => {
      selectionStyle.textContent = allowSelection
        ? ""
        : /* css */ `
      &, * {
        user-select: none;
        -webkit-user-select: none;
      }
    `
    }
    updateTextSelection(false)
    document.head.appendChild(selectionStyle)

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Control") updateTextSelection(true)
    }
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Control") updateTextSelection(false)
    }
    const handleWindowBlur = () => updateTextSelection(false)

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)
    window.addEventListener("blur", handleWindowBlur)

    return () => {
      cursorStyle.remove()
      selectionStyle.remove()
      document.body.style.cursor = previousBodyCursor
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
      window.removeEventListener("blur", handleWindowBlur)
    }
  }, [settings.cursor.visible])

  useEffect(() => {
    cursorX.set(window.innerWidth / 2)
    cursorY.set(window.innerHeight / 2)

    const stopScrollInertia = () => {
      if (scrollInertiaFrameRef.current !== null) {
        cancelAnimationFrame(scrollInertiaFrameRef.current)
        scrollInertiaFrameRef.current = null
      }
    }

    const startScrollInertia = () => {
      const target = dragScrollTargetRef.current
      if (
        !target ||
        Math.hypot(dragScrollVelocityRef.current.x, dragScrollVelocityRef.current.y) < 0.02
      ) {
        dragScrollTargetRef.current = null
        return
      }

      let previousTime = performance.now()
      const animate = (time: number) => {
        const currentTarget = dragScrollTargetRef.current
        if (!currentTarget) {
          scrollInertiaFrameRef.current = null
          return
        }

        const elapsed = Math.min(time - previousTime, 32)
        previousTime = time
        const velocity = dragScrollVelocityRef.current
        const previousScrollLeft = currentTarget.scrollLeft
        const previousScrollTop = currentTarget.scrollTop

        currentTarget.scrollLeft += velocity.x * elapsed
        currentTarget.scrollTop += velocity.y * elapsed

        if (currentTarget.scrollLeft === previousScrollLeft) velocity.x = 0
        if (currentTarget.scrollTop === previousScrollTop) velocity.y = 0

        const friction = Math.pow(0.92, elapsed / 16.67)
        velocity.x *= friction
        velocity.y *= friction

        if (Math.hypot(velocity.x, velocity.y) < 0.02) {
          scrollInertiaFrameRef.current = null
          dragScrollTargetRef.current = null
          return
        }

        scrollInertiaFrameRef.current = requestAnimationFrame(animate)
      }

      scrollInertiaFrameRef.current = requestAnimationFrame(animate)
    }

    const clearScrollDrag = () => {
      isDragScrollingRef.current = false
      dragScrollTargetRef.current = null
      dragScrollVelocityRef.current = { x: 0, y: 0 }
      dragScrollDistanceRef.current = 0
    }

    const clearClickSuppression = () => {
      suppressClickRef.current = false
      if (suppressClickTimeoutRef.current !== null) {
        window.clearTimeout(suppressClickTimeoutRef.current)
        suppressClickTimeoutRef.current = null
      }
    }

    const handleClick = (e: MouseEvent) => {
      if (!suppressClickRef.current) return

      clearClickSuppression()
      e.preventDefault()
      e.stopPropagation()
    }

    const isOverScrollbar = (x: number, y: number) => {
      let element = document.elementFromPoint(x, y) as HTMLElement | null

      while (element && element !== document.documentElement) {
        const style = window.getComputedStyle(element)
        const hasVerticalScrollbar =
          (style.overflowY === "auto" ||
            style.overflowY === "scroll" ||
            style.overflowY === "overlay") &&
          element.scrollHeight > element.clientHeight

        if (hasVerticalScrollbar) {
          const rect = element.getBoundingClientRect()
          if (
            x >= rect.left + element.clientWidth &&
            x <= rect.right &&
            y >= rect.top &&
            y <= rect.bottom
          ) {
            return true
          }
        }

        element = element.parentElement
      }

      return false
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        setIsCursorOnPage(false)
        return
      }

      if (e.ctrlKey && isDragScrollingRef.current) {
        clearScrollDrag()
      }

      const dragScrollTarget = dragScrollTargetRef.current
      if (isDragScrollingRef.current && dragScrollTarget) {
        const deltaX = dragScrollPositionRef.current.x - e.clientX
        const deltaY = dragScrollPositionRef.current.y - e.clientY
        dragScrollTarget.scrollLeft += deltaX
        dragScrollTarget.scrollTop += deltaY
        dragScrollDistanceRef.current += Math.hypot(deltaX, deltaY)

        const currentTime = performance.now()
        const elapsed = Math.max(currentTime - dragScrollTimeRef.current, 1)
        const instantaneousVelocity = { x: deltaX / elapsed, y: deltaY / elapsed }
        dragScrollVelocityRef.current = {
          x: dragScrollVelocityRef.current.x * 0.65 + instantaneousVelocity.x * 0.35,
          y: dragScrollVelocityRef.current.y * 0.65 + instantaneousVelocity.y * 0.35,
        }
        dragScrollTimeRef.current = currentTime
        dragScrollPositionRef.current = { x: e.clientX, y: e.clientY }
      }

      cursorX.set(e.clientX)
      cursorY.set(e.clientY)

      if (isOverScrollbar(e.clientX, e.clientY)) {
        setIsCursorOnPage(false)
        return
      }

      setIsCursorOnPage(true)

      if (dragRotationStateRef.current !== "NotDragging") {
        const newDistance = Math.sqrt(
          Math.pow(e.clientX - rotationCenterRef.current.x, 2) +
          Math.pow(e.clientY - rotationCenterRef.current.y, 2),
        )
        if (showDebug) setDistance(newDistance)

        if (dragRotationStateRef.current === "DragStarted" && newDistance > DRAG_START_THRESHOLD) {
          setDragRotationState("Rotating")
        }

        if (dragRotationStateRef.current === "Rotating" && newDistance > 0) {
          const offsetX = e.clientX - rotationCenterRef.current.x
          const offsetY = e.clientY - rotationCenterRef.current.y

          const degrees = (Math.atan2(-offsetX, offsetY) * 180) / Math.PI + 24.3

          let diff = (degrees - rotationRef.current) % 360
          if (diff < -180) diff += 360
          if (diff > 180) diff -= 360
          const targetDegrees = rotationRef.current + diff

          rotationRef.current = targetDegrees
          pendingRotationRef.current = targetDegrees
          if (rotationFrameRef.current === null) {
            rotationFrameRef.current = requestAnimationFrame(() => {
              setRotation(pendingRotationRef.current)
              rotationFrameRef.current = null
            })
          }
        }

        if (newDistance > FLOATING_THRESHOLD) {
          const lerpFactor = 0.04
          const nextRotationCenter = {
            x: rotationCenterRef.current.x + (e.clientX - rotationCenterRef.current.x) * lerpFactor,
            y: rotationCenterRef.current.y + (e.clientY - rotationCenterRef.current.y) * lerpFactor,
          }
          rotationCenterRef.current = nextRotationCenter
          if (showDebug) setRotationCenter(nextRotationCenter)
        }
      }
    }

    const handlePointerDown = (e: PointerEvent) => {
      clearClickSuppression()
      stopScrollInertia()
      dragScrollTargetRef.current = null
      isDragScrollingRef.current = false
      dragScrollVelocityRef.current = { x: 0, y: 0 }
      dragScrollDistanceRef.current = 0

      if (e.pointerType === "touch") return
      if (isOverScrollbar(e.clientX, e.clientY)) {
        setIsCursorOnPage(false)
        return
      }

      isDragScrollingRef.current = e.button === 0 && !e.ctrlKey
      if (e.button === 0 && !e.ctrlKey) {
        let element = e.target instanceof Element ? e.target : null
        while (element && element !== document.body) {
          if (element instanceof HTMLElement) {
            const style = window.getComputedStyle(element)
            const canScrollX = style.overflowX === "auto" || style.overflowX === "scroll"
            const canScrollY = style.overflowY === "auto" || style.overflowY === "scroll"

            if (
              (canScrollX && element.scrollWidth > element.clientWidth) ||
              (canScrollY && element.scrollHeight > element.clientHeight)
            ) {
              break
            }
          }

          element = element.parentElement
        }

        dragScrollTargetRef.current =
          element instanceof HTMLElement && element !== document.body
            ? element
            : (document.scrollingElement as HTMLElement | null)
        dragScrollPositionRef.current = { x: e.clientX, y: e.clientY }
        dragScrollTimeRef.current = performance.now()
      }

      setIsMouseDown(true)
      const nextRotationCenter = { x: e.clientX, y: e.clientY }
      rotationCenterRef.current = nextRotationCenter
      if (showDebug) setRotationCenter(nextRotationCenter)
      setDragRotationState("DragStarted")
      if (showDebug) setDistance(0)

      setScale(0.9)
    }

    const finishPointerInteraction = (allowInertia: boolean) => {
      const wasDragScroll = dragScrollDistanceRef.current > DRAG_SCROLL_CLICK_THRESHOLD
      isDragScrollingRef.current = false

      if (wasDragScroll && allowInertia) {
        suppressClickRef.current = true
        if (suppressClickTimeoutRef.current !== null) {
          window.clearTimeout(suppressClickTimeoutRef.current)
        }
        suppressClickTimeoutRef.current = window.setTimeout(() => {
          clearClickSuppression()
        }, 500)
        startScrollInertia()
      } else {
        stopScrollInertia()
        dragScrollTargetRef.current = null
        dragScrollVelocityRef.current = { x: 0, y: 0 }
      }
      dragScrollDistanceRef.current = 0

      if (!isMouseDownRef.current) return

      if (rotationFrameRef.current !== null) {
        cancelAnimationFrame(rotationFrameRef.current)
        rotationFrameRef.current = null
      }

      setIsMouseDown(false)
      setScale(1)

      if (dragRotationStateRef.current !== "NotDragging") {
        setPreviousRotation(rotationRef.current)
        setRotation(0)
        rotationRef.current = 0
        setDragRotationState("NotDragging")
      }

      if (showDebug) setDistance(0)
    }

    const handlePointerUp = () => finishPointerInteraction(true)
    const handlePointerCancel = () => finishPointerInteraction(false)
    const handleWindowBlur = () => {
      finishPointerInteraction(false)
    }

    const handlePointerEnter = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        setIsCursorOnPage(false)
        return
      }

      setIsCursorOnPage(true)
      if (cursorTimeoutRef.current) {
        clearTimeout(cursorTimeoutRef.current)
        cursorTimeoutRef.current = null
      }
    }

    const handlePointerLeave = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        setIsCursorOnPage(false)
        return
      }

      cursorTimeoutRef.current = setTimeout(() => {
        setIsCursorOnPage(false)
      }, 100)
    }

    document.addEventListener("pointermove", handlePointerMove)
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("pointerup", handlePointerUp)
    document.addEventListener("pointercancel", handlePointerCancel)
    document.addEventListener("click", handleClick, true)
    window.addEventListener("blur", handleWindowBlur)
    document.documentElement.addEventListener("pointerenter", handlePointerEnter)
    document.documentElement.addEventListener("pointerleave", handlePointerLeave)

    return () => {
      document.removeEventListener("pointermove", handlePointerMove)
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("pointerup", handlePointerUp)
      document.removeEventListener("pointercancel", handlePointerCancel)
      document.removeEventListener("click", handleClick, true)
      window.removeEventListener("blur", handleWindowBlur)
      stopScrollInertia()
      clearScrollDrag()
      if (suppressClickTimeoutRef.current !== null) {
        window.clearTimeout(suppressClickTimeoutRef.current)
        suppressClickTimeoutRef.current = null
      }
      document.documentElement.removeEventListener("pointerenter", handlePointerEnter)
      document.documentElement.removeEventListener("pointerleave", handlePointerLeave)
      if (cursorTimeoutRef.current) {
        clearTimeout(cursorTimeoutRef.current)
      }
      if (rotationFrameRef.current !== null) {
        cancelAnimationFrame(rotationFrameRef.current)
      }
    }
  }, [])

  const cursorColor = isMouseDown ? "#ff69b4" : "black"

  return (
    <>
      {mounted && settings.cursor.visible && (
        <motion.svg
          ref={cursorRef}
          width={settings.cursor.size}
          height={settings.cursor.size * (37 / 28)}
          viewBox="0 0 28 37"
          xmlns="http://www.w3.org/2000/svg"
          className="fixed pointer-events-none z-9999999999" // 10 только потому что при ошибках nextjs я не видел курсора XD
          style={{
            transformOrigin: "top left",
            x: cursorX,
            y: cursorY,
          }}
          animate={{
            rotate: rotation,
            scale: scale,
            opacity: isCursorOnPage ? 1 : 0,
          }}
          transition={{
            rotate:
              dragRotationState === "Rotating"
                ? { duration: 0.12, ease: [0.25, 1, 0.5, 1] }
                : {
                  duration: 0.4 * (0.5 + Math.abs(previousRotation) / 960),
                  ease: [0.34, 1.56, 0.64, 1],
                },
            scale: isMouseDown
              ? { duration: 0.8, ease: [0.25, 1, 0.5, 1] }
              : { duration: 0.5, ease: [0.34, 1.56, 0.64, 1] },
            opacity: { duration: 0.2 },
          }}
        >
          <path
            d="
            M 1.57617 1.09473
            C 1.92753 0.930231 2.34258 0.983077 2.64062 1.23145
            L 26.6406 21.2314
            C 26.9539 21.4926 27.0772 21.9184 26.9521 22.3066
            C 26.827 22.6949 26.4782 22.968 26.0713 22.9971
            L 12.4434 23.9697
            L 2.70703 33.707
            C 2.42103 33.993 1.99086 34.0786 1.61719 33.9238
            C 1.24359 33.769 1 33.4044 1 33V2
            L 1.01074 1.85645
            C 1.05852 1.52671 1.26873 1.23873 1.57617 1.09473Z"
            fill={cursorColor}
            fillOpacity="0.8"
            stroke="white"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle
            cx="16"
            cy="32"
            r="3"
            fill={cursorColor}
            stroke="white"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </motion.svg>
      )}

      {/* Debug Rotation Center Marker */}
      {mounted && settings.cursor.visible && showDebug && dragRotationState !== "NotDragging" && (
        <motion.div
          className="fixed pointer-events-none rounded-full bg-gray-500/50"
          style={{
            left: rotationCenter.x - DRAG_START_THRESHOLD,
            top: rotationCenter.y - DRAG_START_THRESHOLD,
            width: DRAG_START_THRESHOLD * 2,
            height: DRAG_START_THRESHOLD * 2,
            zIndex: 2147483647,
          }}
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0 }}
        />
      )}

      {/* Debug */}
      {mounted && settings.cursor.visible && showDebug && (
        <div className="fixed top-21 right-18 z-10001 bg-[rgb(31,31,31)]/50 backdrop-blur-md p-4 text-white rounded-lg border border-white/10 font-mono text-sm">
          <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
            <span className="text-gray-500 text-right">isCursorOnPage</span>
            <span className={`font-bold ${isCursorOnPage ? "text-green-400" : "text-red-400"}`}>
              {isCursorOnPage.toString()}
            </span>

            <span className="text-gray-500 text-right">isMouseDown</span>
            <span className={`font-bold ${isMouseDown ? "text-green-400" : "text-red-400"}`}>
              {isMouseDown.toString()}
            </span>

            <div className="col-span-2 h-px bg-foreground/10 my-1" />

            <span className="text-gray-500 text-right">rotation</span>
            <span className="font-bold">{rotation.toFixed(2)}deg</span>

            <span className="text-gray-500 text-right">spinCount</span>
            <span className="font-bold">{(rotation / 360).toFixed(2)}</span>

            <span className="text-gray-500 text-right">timeMultiplier</span>
            <span className="font-bold">{(0.4 * (0.5 + Math.abs(rotation) / 960)).toFixed(1)}</span>

            <div className="col-span-2 h-px bg-foreground/10 my-1" />

            <span className="text-gray-500 text-right">dragRotationState</span>
            <span className="font-bold">{dragRotationState}</span>

            <span className="text-gray-500 text-right">distance</span>
            <span className="font-bold">{distance.toFixed(2)}px</span>

            <span className="text-gray-500 text-right">rotationCenter</span>
            <span className="font-bold">
              ({rotationCenter.x.toFixed(0)}, {rotationCenter.y.toFixed(0)})
            </span>
          </div>
        </div>
      )}
    </>
  )
}
