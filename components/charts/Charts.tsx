"use client"

import dynamic from "next/dynamic"
import { memo, Suspense, useMemo } from "react"
import { AnimatePresence, motion } from "motion/react"
import { LoaderCircle } from "lucide-react"
import { cn } from "cn"

import { type StreamRawEvent, useStreamStats } from "@/stream"
import {
  buildIntervals,
  buildRollingMetricsFromEvents,
  buildPointsFromEvents,
  buildUnstableRatePointsFromEvents,
} from "@/stream/core/metrics"

import { BpmLineChart } from "@/components/charts/BpmLineChart"
import { DistributionChart } from "@/components/charts/DistributionChart"
import { ChartsEmptyState } from "@/components/charts/ChartsEmptyState"

import { useDevice } from "@/hooks/useDevice"

// хер его знает зачем, но да ладно.
const DifferenceChart = dynamic(() =>
  import("@/components/charts/DifferenceChart").then((mod) => mod.DifferenceChart),
)
const PianoRollChart = dynamic(() =>
  import("@/components/charts/PianoRollChart").then((mod) => mod.PianoRollChart),
)

export const Charts = memo(function Charts({
  events = [],
  hidePianoRoll,
  hideDistribution,
  flex,
}: {
  events?: StreamRawEvent[]
  hidePianoRoll?: boolean
  hideDistribution?: boolean
  flex?: boolean
}) {
  const { isMobile } = useDevice()

  const isRunning = useStreamStats((s) => s.live.running)
  const liveEvents = useStreamStats((state) => state.chartEvents)
  const history = useStreamStats((state) => state.history)
  const historyLoaded = useStreamStats((state) => state.historyLoaded)
  const fallbackEvents = history[0]?.events ?? []

  const displayEvents = useMemo(() => {
    if (events.length > 0) return events
    if (liveEvents.length > 0) return liveEvents
    return fallbackEvents
  }, [events, fallbackEvents, liveEvents])

  const points = useMemo(() => buildPointsFromEvents(displayEvents), [displayEvents])
  const intervals = useMemo(() => buildIntervals(displayEvents), [displayEvents])
  const rollingPoints = useMemo(() => buildRollingMetricsFromEvents(displayEvents), [displayEvents])
  const unstableRatePoints = useMemo(
    () => buildUnstableRatePointsFromEvents(displayEvents),
    [displayEvents],
  )

  const isEmpty = historyLoaded && !intervals.length && !isRunning

  return (
    <AnimatePresence mode="wait" initial={false}>
      <Suspense
        fallback={
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 flex items-center justify-center"
          >
            <LoaderCircle className="animate-spin" />
          </motion.div>
        }
      >
        {isEmpty ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <ChartsEmptyState isMobile={isMobile} />
          </motion.div>
        ) : (
          <motion.div
            key="charts"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="space-y-6 min-w-0"
          >
            <BpmLineChart
              points={points}
              events={displayEvents}
              rollingPoints={rollingPoints}
              regularUrPoints={unstableRatePoints}
            />

            <div
              className={cn(
                "transition-all duration-300 min-w-0",
                flex
                  ? "flex flex-col gap-6 min-w-0"
                  : !hideDistribution && "grid gap-6 xl:grid-cols-2 min-w-0",
              )}
            >
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div
                  key="difference"
                  layout
                  transition={{ duration: 0.35, ease: "easeInOut" }}
                  className="min-w-0"
                >
                  <DifferenceChart points={points} />
                </motion.div>

                {hideDistribution ? null : (
                  <motion.div
                    key="distribution"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="min-w-0"
                  >
                    <DistributionChart intervals={intervals} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <AnimatePresence initial={false} mode="popLayout">
              {hidePianoRoll ? null : (
                <motion.div
                  key="piano-roll"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <PianoRollChart events={displayEvents} />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </Suspense>
    </AnimatePresence>
  )
})

export default Charts
