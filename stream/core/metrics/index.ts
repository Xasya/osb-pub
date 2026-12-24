export function round(value: number, digits = 2) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export { addMetricEvent, createRunMetrics, emptyKeyCounts } from "../engine"
export { calculateBpmFromMetrics } from "./bpm"
export {
  calculateUnstableRateFromMetrics,
  buildUnstableRatePointsFromEvents,
} from "./unstableRate"
export { buildIntervals, buildPointsFromEvents } from "./points"
export { buildRollingMetricsFromEvents, ROLLING_WINDOW_SIZE } from "./rolling"
export type { UnstableRatePoint } from "./unstableRate"
export type { RollingMetricPoint } from "./rolling"
