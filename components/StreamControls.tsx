// "use client"

import { useState, useCallback, useEffect, memo } from "react"
import { ChevronDown, Plus, Trash2 } from "lucide-react"
import { cn } from "cn"

import { useStreamStats, type StreamMode } from "@/stream"
import { useSettings } from "@/providers/settings-provider"

import { Button } from "@/components/ui/button"
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Kbd } from "@/components/ui/kbd"
import { useDevice } from "@/hooks/useDevice"

const ModeButton = memo(function ModeButton({
  mode,
  currentMode,
  onClick,
  label,
  className,
}: {
  mode: StreamMode
  currentMode: StreamMode
  onClick: (mode: StreamMode) => void
  label: string
  className?: string
}) {
  const isActive = mode === currentMode

  return (
    <button
      type="button"
      onClick={() => onClick(mode)}
      className={cn(
        "h-7 px-3 text-[12px] font-semibold font-mono uppercase tracking-wide transition-all",
        isActive
          ? "bg-pink-400/30 text-white shadow-sm"
          : "text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200",
        className,
      )}
    >
      {label}
    </button>
  )
})

const LimitInput = memo(function LimitInput({
  value,
  disabled,
  onChange,
  mode,
  onModeChange,
}: {
  value: string
  disabled: boolean
  onChange: (value: string) => void
  mode: StreamMode
  onModeChange: (mode: StreamMode) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const { settings, updateSettings } = useSettings()
  const { presets } = settings.stream

  const currentPresets = presets[mode]

  const savePresets = (modeType: StreamMode, nextPresets: number[]) => {
    if (modeType === "time") {
      updateSettings({ stream: { presets: { ...presets, time: nextPresets } } })
    } else {
      updateSettings({ stream: { presets: { ...presets, clicks: nextPresets } } })
    }
  }

  const addCurrentAsPreset = () => {
    const num = parseInt(value, 10)
    if (!isNaN(num) && num > 0) {
      if (!currentPresets.includes(num)) {
        const sorted = [...currentPresets, num].sort((a, b) => a - b)
        savePresets(mode, sorted)
      }
    }
  }

  const removePreset = (presetToDelete: number) => {
    const next = currentPresets.filter((p) => p !== presetToDelete)
    savePresets(mode, next)
  }

  const parsedValue = parseInt(value, 10)
  const isCurrentValuePreset = !isNaN(parsedValue) && currentPresets.includes(parsedValue)

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <div
        className={cn(
          "flex rounded-md bg-zinc-800/80 transition-all",
          "focus-within:ring-2 focus-within:ring-[#ec5fac]/30",
          disabled && "opacity-50",
        )}
      >
        <div className="flex items-center gap-0.5 border-r px-0.5">
          <ModeButton
            mode="time"
            currentMode={mode}
            onClick={onModeChange}
            label="Sec"
            className="rounded-bl-sm rounded-tl-sm rounded-tr-none rounded-br-none"
          />
          <ModeButton
            mode="clicks"
            currentMode={mode}
            onClick={onModeChange}
            label="Clicks"
            className="rounded-none"
          />
        </div>

        <div className="flex h-8 w-20 items-center justify-between pl-3 pr-1 gap-1">
          <input
            value={value}
            disabled={disabled}
            onChange={(e) => {
              const clean = e.target.value.replace(/\D/g, "").slice(0, 5)
              onChange(clean)
            }}
            inputMode="numeric"
            className="w-full min-w-0 bg-transparent text-left font-mono text-sm font-semibold text-zinc-100 outline-none"
          />
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="h-6 w-6 rounded-sm flex items-center justify-center text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700/50 transition-all disabled:opacity-50 cursor-pointer"
            >
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </button>
          </PopoverTrigger>
        </div>
      </div>

      <PopoverContent
        className="w-52 p-3 bg-zinc-900 border border-zinc-700/50 text-zinc-100 rounded-lg shadow-xl animate-fade-up"
        align="end"
        side="bottom"
        sideOffset={10}
      >
        <div className="flex flex-col gap-3">
          <div className="text-xs font-semibold text-zinc-400 font-mono tracking-wider uppercase">
            {mode === "time" ? "Presets (Sec)" : "Presets (Clicks)"}
          </div>

          <div className="flex flex-col gap-1 max-h-40 overflow-y-auto pr-1 scrollbar-thin">
            {currentPresets.map((preset) => (
              <div
                key={preset}
                className="group flex items-center justify-between h-7 rounded bg-zinc-800/60 hover:bg-zinc-800 transition-all font-mono text-xs pl-2 pr-1"
              >
                <button
                  type="button"
                  onClick={() => {
                    onChange(String(preset))
                    setIsOpen(false)
                  }}
                  className="flex-1 text-left text-zinc-200 hover:text-white font-medium h-full flex items-center cursor-pointer"
                >
                  {preset}
                </button>
                <button
                  type="button"
                  onClick={() => removePreset(preset)}
                  className="h-5 w-5 rounded flex items-center justify-center text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                  title="Remove preset"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="h-px bg-zinc-800" />

          <button
            type="button"
            onClick={addCurrentAsPreset}
            disabled={isCurrentValuePreset || isNaN(parsedValue) || parsedValue <= 0}
            className={cn(
              "w-full h-8 rounded bg-zinc-800 border border-zinc-700/50 font-mono text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer",
              isCurrentValuePreset
                ? "opacity-50 text-zinc-500 cursor-not-allowed"
                : "hover:bg-[#ec5fac]/10 hover:border-[#ec5fac]/40 hover:text-[#ec5fac] text-zinc-300",
            )}
          >
            <Plus className="h-3.5 w-3.5" />
            {isCurrentValuePreset
              ? "Already saved"
              : `Save current (${value} ${mode === "time" ? "Sec" : "Clicks"})`}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
})

export default function StreamControls() {
  const { isMobile } = useDevice()

  const running = useStreamStats((s) => s.run?.running ?? false)
  const start = useStreamStats((s) => s.start)
  const stop = useStreamStats((s) => s.stop)

  const { settings, updateSettings } = useSettings()
  const { mode, limit: draftLimit } = settings.stream

  const updateLimit = useCallback(
    (value: string) => {
      updateSettings({ stream: { limit: value } })
    },
    [updateSettings],
  )

  const updateMode = useCallback(
    (nextMode: StreamMode) => {
      updateSettings({ stream: { mode: nextMode } })
    },
    [updateSettings],
  )

  const handleToggle = useCallback(() => {
    if (running) {
      stop()
      return
    }

    const parsed = Number(draftLimit)
    const safeLimit = Number.isFinite(parsed) && parsed > 0 ? parsed : 10

    start(mode, safeLimit)
  }, [running, stop, start, mode, draftLimit])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return

      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest("button, a, [role='button'], [role='link']"))
      ) {
        return
      }

      event.preventDefault()
      handleToggle()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleToggle])

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-semibold font-mono text-zinc-400"></span>
      </div>

      <LimitInput
        value={draftLimit}
        disabled={running}
        onChange={updateLimit}
        mode={mode}
        onModeChange={updateMode}
      />

      <Tooltip delayDuration={1000}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            data-stream-toggle
            onClick={handleToggle}
            disabled={isMobile}
            className={cn(
              "h-9 w-20 rounded-md text-xs font-bold font-mono uppercase tracking-wider text-white shadow-lg transition-all",
              running ? "bg-rose-800 hover:bg-rose-900" : "bg-emerald-800 hover:bg-emerald-900",
            )}
          >
            {running ? "Stop" : "Start"}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end">
          Press <Kbd className="uppercase">Space</Kbd> to start / stop
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
