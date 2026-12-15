export function round(value: number, digits = 2) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export { addMetricEvent, createRunMetrics, emptyKeyCounts } from "./engine"
export { calculateBpmFromMetrics } from "./metrics/bpm"
export {
  calculateUnstableRateFromMetrics,
  buildUnstableRatePointsFromEvents,
} from "./metrics/unstableRate"
export { buildIntervals, buildPointsFromEvents } from "./metrics/points"
export { buildRollingMetricsFromEvents, ROLLING_WINDOW_SIZE } from "./metrics/rolling"
export type { UnstableRatePoint } from "./metrics/unstableRate"
export type { RollingMetricPoint } from "./metrics/rolling"
