import type { RunMetrics } from "../types"

export function calculateBpmFromMetrics(metrics: RunMetrics): number {
  if (metrics.intervalCount === 0 || metrics.intervalSum <= 0) return 0
  return (metrics.intervalCount / metrics.intervalSum) * 15000
}
