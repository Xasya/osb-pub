"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "cn"

type TooltipTouchContextValue = {
  startTouch: () => void
  endTouch: () => void
}

const MIN_TOUCH_HOLD_DURATION = 400

const TooltipTouchContext = React.createContext<TooltipTouchContextValue | null>(null)

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  )
}

function Tooltip({
  delayDuration,
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen ?? false)
  const [touchOpen, setTouchOpen] = React.useState(false)
  const touchOpenRef = React.useRef(false)
  const touchTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const isControlled = open !== undefined
  const isOpen = (isControlled ? open : uncontrolledOpen) || touchOpen
  const touchHoldDuration = Math.max(
    MIN_TOUCH_HOLD_DURATION,
    (delayDuration ?? 0) - MIN_TOUCH_HOLD_DURATION,
  )

  const startTouch = React.useCallback(() => {
    if (touchTimer.current) clearTimeout(touchTimer.current)
    touchTimer.current = setTimeout(() => {
      touchOpenRef.current = true
      setTouchOpen(true)
      onOpenChange?.(true)
    }, touchHoldDuration)
  }, [onOpenChange, touchHoldDuration])

  const endTouch = React.useCallback(() => {
    if (touchTimer.current) clearTimeout(touchTimer.current)
    touchTimer.current = null
    if (touchOpenRef.current) {
      touchOpenRef.current = false
      setTouchOpen(false)
      onOpenChange?.(false)
    }
  }, [onOpenChange])

  React.useEffect(() => {
    return () => {
      if (touchTimer.current) clearTimeout(touchTimer.current)
    }
  }, [])

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    if (!isControlled) setUncontrolledOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }, [isControlled, onOpenChange])

  return (
    <TooltipProvider>
      <TooltipTouchContext.Provider value={{ startTouch, endTouch }}>
        <TooltipPrimitive.Root
          data-slot="tooltip"
          open={isOpen}
          onOpenChange={handleOpenChange}
          delayDuration={delayDuration}
          {...props}
        />
      </TooltipTouchContext.Provider>
    </TooltipProvider>
  )
}

function TooltipTrigger({
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  onFocus,
  onBlur,
  onPointerMove,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  const touchContext = React.useContext(TooltipTouchContext)
  const suppressPointerOpen = React.useRef(false)
  const suppressionTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    return () => {
      if (suppressionTimer.current) clearTimeout(suppressionTimer.current)
    }
  }, [])

  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      onTouchStart={(event) => {
        onTouchStart?.(event)
        suppressPointerOpen.current = true
        if (suppressionTimer.current) clearTimeout(suppressionTimer.current)
        if (!event.defaultPrevented) touchContext?.startTouch()
      }}
      onTouchEnd={(event) => {
        onTouchEnd?.(event)
        touchContext?.endTouch()
        suppressionTimer.current = setTimeout(() => {
          suppressPointerOpen.current = false
          suppressionTimer.current = null
        }, MIN_TOUCH_HOLD_DURATION)
      }}
      onTouchCancel={(event) => {
        onTouchCancel?.(event)
        touchContext?.endTouch()
        suppressionTimer.current = setTimeout(() => {
          suppressPointerOpen.current = false
          suppressionTimer.current = null
        }, MIN_TOUCH_HOLD_DURATION)
      }}
      onFocus={(event) => {
        onFocus?.(event)
        if (suppressPointerOpen.current) event.preventDefault()
      }}
      onBlur={(event) => {
        onBlur?.(event)
        suppressPointerOpen.current = false
        if (suppressionTimer.current) clearTimeout(suppressionTimer.current)
        suppressionTimer.current = null
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        if (suppressPointerOpen.current && event.pointerType !== "touch") {
          event.preventDefault()
        }
      }}
      {...props}
    />
  )
}

function TooltipContent({
  className,
  sideOffset = 0,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "bg-primary-foreground text-primary border border-primary/25 animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 z-50 w-fit origin-(--radix-tooltip-content-transform-origin) rounded-md px-3 py-1.5 text-sm text-balance",
          className,
        )}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className="bg-primary-foreground border-e border-b border-primary/25 fill-primary-foreground z-50 size-2.5 translate-y-[calc(-50%)] rotate-45" />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
