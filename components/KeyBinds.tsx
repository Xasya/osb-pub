"use client"

import { useEffect, useState } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

import { useKeyBindings, useInputEngine, formatKey } from "@/stream"
import { useSettings } from "@/providers/settings-provider"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

//
export default function Keybinds() {
  const { bindings, updateBinding } = useKeyBindings()
  const { updateSettings } = useSettings()
  const [activeBind, setActiveBind] = useState<"k1" | "k2" | null>(null)

  const pressedKeys = useInputEngine((s) => s.pressedKeys)

  const blockKeyboardClick = (e: React.KeyboardEvent) => {
    if (e.code === "Space" || e.code === "AltLeft") {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  useEffect(() => {
    if (!activeBind) return

    const listener = (e: KeyboardEvent) => {
      const code = updateBinding(activeBind, e)
      if (code) {
        updateSettings({ keybinds: useKeyBindings.getState().bindings })
      }
      setActiveBind(null)
    }

    window.addEventListener("keydown", listener)

    return () => {
      window.removeEventListener("keydown", listener)
    }
  }, [activeBind, updateBinding, updateSettings])

  return (
    <div className="flex-col space-y-1 items-center">
      <div className="flex gap-2 items-center">
        {Object.entries(bindings).map(([bind, key]) => {
          const formattedKey = formatKey(key)

          return (
            <Tooltip key={bind}>
              <TooltipTrigger asChild>
                <Button
                  variant={activeBind === bind ? "activeBind" : "outline"}
                  onClick={() => setActiveBind(bind as "k1" | "k2")}
                  onKeyDown={blockKeyboardClick}
                  className={cn(
                    "w-12 h-12 transition-all duration-50 focus-visible:ring-0",
                    pressedKeys.has(key) && "scale-90 bg-muted border-white/50 border-4",
                  )}
                >
                  {formattedKey.slice(0, 3)}
                </Button>
              </TooltipTrigger>

              {formattedKey.length > 3 && (
                <TooltipContent>{formattedKey}</TooltipContent>
              )}
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}
