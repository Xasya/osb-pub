"use client"

import { Fragment, memo, useMemo } from "react"
import { ChartContainer, ChartContainerEmpty } from "./ChartContainer"

export const DistributionChart = memo(function DistributionChart({
  intervals,
}: {
  intervals: number[]
}) {
  const histogram = useMemo(() => {
    if (intervals.length === 0) return []

    const bins = 8
    const min = Math.min(...intervals)
    const max = Math.max(...intervals)
    const range = Math.max(max - min, 1)
    const step = range / bins

    const counts = new Array(bins).fill(0)

    for (const interval of intervals) {
      const index = Math.min(
        bins - 1,
        Math.floor((interval - min) / step),
      )

      counts[index]++
    }

    const histogramByLabel = new Map<string, number>()

    counts.forEach((count, index) => {
      if (count === 0) return

      const lower = min + step * index
      const upper = index === bins - 1 ? max : lower + step
      const label = `${Math.round(lower)}-${Math.round(upper)} ms`

      histogramByLabel.set(
        label,
        (histogramByLabel.get(label) ?? 0) + count,
      )
    })

    return Array.from(
      histogramByLabel,
      ([label, count]) => ({ label, count }),
    )
  }, [intervals])

  const maxHistogramCount = Math.max(
    1,
    ...histogram.map((item) => item.count),
  )

  return (
    <ChartContainer title="Distribution">
      <div className="pt-4 flex-1">
        {histogram.length > 0 ? (
          <div className="grid grid-cols-[max-content_max-content_minmax(0,1fr)] items-center gap-x-2 gap-y-3">
            {histogram.map((bin, index) => (
              <Fragment key={`${index}-${bin.label}`}>
                <span className="text-nowrap rounded-md bg-accent/10 px-2 text-sm text-center">
                  {bin.count}
                </span>

                <span className="text-nowrap rounded-md bg-accent/10 px-2 text-sm text-center">
                  {bin.label}
                </span>

                <div className="h-3.5 w-full overflow-hidden rounded-full bg-foreground/5">
                  <div
                    className="h-full rounded-full bg-[#38bdf8]"
                    style={{
                      width: `${(bin.count / maxHistogramCount) * 100}%`,
                    }}
                  />
                </div>
              </Fragment>
            ))}
          </div>
        ) : (
          <ChartContainerEmpty />
        )}
      </div>
    </ChartContainer>
  )
})