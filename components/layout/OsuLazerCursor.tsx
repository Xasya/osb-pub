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

  const dragRotationStateRef = useRef<DragRotationState>("NotDragging")
  const rotationCenterRef = useRef({ x: 0, y: 0 })
  const rotationRef = useRef(0)
  const isMouseDownRef = useRef(false)
  const pendingRotationRef = useRef(0)
  const rotationFrameRef = useRef<number | null>(null)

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
    const style = document.createElement("style")
    style.textContent = /* css */ `
      &, * {
        cursor: none;
      }
    `

    document.head.appendChild(style)

    return () => {
      style.remove()
      document.body.style.cursor = previousBodyCursor
    }
  }, [settings.cursor.visible])

  useEffect(() => {
    cursorX.set(window.innerWidth / 2)
    cursorY.set(window.innerHeight / 2)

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
      if (e.pointerType === "touch") return
      if (isOverScrollbar(e.clientX, e.clientY)) {
        setIsCursorOnPage(false)
        return
      }
      setIsMouseDown(true)
      const nextRotationCenter = { x: e.clientX, y: e.clientY }
      rotationCenterRef.current = nextRotationCenter
      if (showDebug) setRotationCenter(nextRotationCenter)
      setDragRotationState("DragStarted")
      if (showDebug) setDistance(0)

      setScale(0.9)
    }

    const handleMouseUp = () => {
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
    document.addEventListener("pointerup", handleMouseUp)
    document.addEventListener("pointercancel", handleMouseUp)
    document.documentElement.addEventListener("pointerenter", handlePointerEnter)
    document.documentElement.addEventListener("pointerleave", handlePointerLeave)

    return () => {
      document.removeEventListener("pointermove", handlePointerMove)
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("pointerup", handleMouseUp)
      document.removeEventListener("pointercancel", handleMouseUp)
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
          className="fixed pointer-events-none z-9998 rounded-full bg-gray-500/50"
          style={{
            left: rotationCenter.x - DRAG_START_THRESHOLD,
            top: rotationCenter.y - DRAG_START_THRESHOLD,
            width: DRAG_START_THRESHOLD * 2,
            height: DRAG_START_THRESHOLD * 2,
          }}
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0 }}
        />
      )}

      {/* Debug */}
      {mounted && settings.cursor.visible && showDebug && (
        <div className="fixed top-2 right-2 z-10001 bg-[#1f1f1f] p-4 text-white rounded-lg border border-white/10 font-mono text-sm">
          <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
            <span className="text-gray-500 text-right">isCursorOnPage</span>
            <span className={`font-bold ${isCursorOnPage ? "text-green-400" : "text-red-400"}`}>
              {isCursorOnPage.toString()}
            </span>

            <span className="text-gray-500 text-right">isMouseDown</span>
            <span className={`font-bold ${isMouseDown ? "text-green-400" : "text-red-400"}`}>
              {isMouseDown.toString()}
            </span>

            <div className="col-span-2 h-px bg-white/10 my-1" />

            <span className="text-gray-500 text-right">rotation</span>
            <span className="font-bold">{rotation.toFixed(2)}deg</span>

            <span className="text-gray-500 text-right">spinCount</span>
            <span className="font-bold">{(rotation / 360).toFixed(2)}</span>

            <span className="text-gray-500 text-right">timeMultiplier</span>
            <span className="font-bold">{(0.4 * (0.5 + Math.abs(rotation) / 960)).toFixed(1)}</span>

            <div className="col-span-2 h-px bg-white/10 my-1" />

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
