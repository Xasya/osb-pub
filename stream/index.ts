export type {
  StreamMode,
  StreamRawEvent,
  StreamPoint,
  StreamResult,
  StreamResult as StreamSummary,
  RunMetrics,
  KeyCounts,
  StreamSnapshot,
  KeyEvent,
  KeyCode,
  KeyBindings,
} from "./core/types"

export { isValidStreamResult } from "./core/validation"
export { useStreamStats } from "./store/useStreamStats"
export { useInputEngine } from "./input/inputEngine"
export { useKeyBindings } from "../hooks/useKeyBindings"

export { formatKey } from "./input/inputEngine"
export { buildPointsFromEvents } from "./core/metrics/points"
