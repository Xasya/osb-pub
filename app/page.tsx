"use client"

import { memo, useMemo } from "react"
import { cn } from "cn"
import { AnimatePresence, motion } from "motion/react"

import { useStreamStats } from "@/stream"
import { calculateResultMetrics } from "@/stream/core/analysis"

import StreamControls from "@/components/StreamControls"
import { useSettings } from "@/providers/settings-provider"
import { useDevice } from "@/hooks/useDevice"

import Keybinds from "@/components/KeyBinds"
import KeyOverlay from "@/components/KeyOverlay"
import Metronome from "@/components/Metronome"
import Charts from "@/components/charts/Charts"

const Stat = memo(function Stat({
  label,
  value,
  pink,
  yellow,
  className,
}: {
  label: string
  value: string | number
  pink?: boolean
  yellow?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col justify-center gap-0.5",
        "border-r border-accent-foreground/10",
        "last:border-r-0 pr-4 pb-2 last:pr-0",
        className,
      )}
    >
      <div className="select-none text-[10px] font-semibold uppercase tracking-[0.12em] text-accent-foreground/40">
        {label}
      </div>

      <div
        className={cn(
          "whitespace-nowrap font-mono text-[24px] font-bold leading-none",
          "tabular-nums tracking-tight text-foreground/90",
          pink && "text-pink-400",
          yellow && "text-yellow-200",
        )}
      >
        {value}
      </div>
    </div>
  )
})

export default function MainPage() {
  const { width } = useDevice()

  const { settings } = useSettings()
  const sidebar = settings.sidebar.visible && width > 1080

  const live = useStreamStats((s) => s.live)
  const history = useStreamStats((s) => s.history)

  const lastResultMetrics = useMemo(
    () => (history[0] ? calculateResultMetrics(history[0]) : null),
    [history],
  )

  const bpm = live.running || live.tapCount > 0 ? live.bpm : (lastResultMetrics?.bpm ?? 0)
  const taps = live.running || live.tapCount > 0 ? live.tapCount : (history[0]?.events.length ?? 0)
  const elapsed = live.running || live.tapCount > 0 ? live.elapsed : (history[0]?.duration ?? 0)
  const ur =
    live.running || live.tapCount > 0 ? live.unstableRate : (lastResultMetrics?.unstableRate ?? 0)

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ opacity: { duration: 0.25 } }}
      className="flex h-screen min-h-0 flex-col"
    >
      <AnimatePresence initial={false}>
        {sidebar && (
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="fixed bottom-0 left-0 top-0 z-10 flex w-50 flex-col"
          >
            <KeyOverlay />
            <div className="mt-auto flex justify-center pb-6">
              <Keybinds />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <div className="flex min-h-0 flex-1">
        <motion.aside
          initial={false}
          animate={{ width: !sidebar ? 0 : "12.5rem" }}
          transition={{ duration: 0.25, ease: "easeInOut" }}
          className="flex-none overflow-hidden"
          aria-hidden="true"
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col border-l py-4 px-2">

          <div className="
            flex flex-col items-center justify-center gap-3
            border-b px-2 pb-2.5
            lg:flex-row lg:justify-between lg:gap-2
          ">
            <div className="
              flex flex-wrap items-center justify-center
              gap-x-5 gap-y-3 cursor-default
              lg:justify-start
              max-[400px]:gap-x-3 max-[400px]:gap-y-2
            ">
              <Stat label="TIME" value={`${elapsed}'s`} className="min-w-[10ch] max-sm:min-w-[6ch]" />
              <Stat label="TAPS" value={taps} className="min-w-[7ch] max-sm:min-w-[5ch]" />
              <Stat label="BPM" value={bpm.toFixed(2)} className="min-w-[9ch] max-sm:min-w-[6ch]" pink />
              <Stat label="UR" value={ur.toFixed(2)} className="min-w-[9ch] max-sm:min-w-[6ch]" yellow />
            </div>

            <div className="flex items-center justify-center gap-2 shrink-0">
              <Metronome />
              <StreamControls />
            </div>
          </div>

          <div className="mt-3 min-h-0 min-w-0 flex-1 overflow-y-auto px-2">
            <div className="w-full grid">
              <Charts flex={live.running} hideDistribution={live.running} hidePianoRoll={live.running} />
            </div>
          </div>
        </div>
      </div>
    </motion.main>
  )
}
