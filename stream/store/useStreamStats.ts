import { create } from "zustand"

import type { KeyEvent, RunState, StreamResult, StreamSnapshot } from "../core/types"
import { round } from "../core/metrics"
import { calculateBpmFromMetrics } from "../core/metrics/bpm"
import { calculateUnstableRateFromMetrics } from "../core/metrics/unstableRate"
import { createRun, pressKey, releaseKey, finalize, heldCount } from "../core/engine"
import { buildResult } from "../core/analysis"
import {
  readHistoryOnScroll,
  removeHistoryItem,
  writeHistoryItem,
} from "../storage/history"
import { clearStore } from "@/stream/storage/indexedDB"
import { useKeyBindings } from "../../hooks/useKeyBindings"

const LIVE_UPDATE_MS = 75
const CHART_UPDATE_MS = 25

const emptyLive: StreamSnapshot = {
  running: false,
  mode: "time",
  limit: 10,
  elapsed: 0,
  tapCount: 0,
  bpm: 0,
  unstableRate: 0,
}

let liveTimer: number | null = null
let autoStopTimer: number | null = null
let chartTimer: number | null = null

function createSnapshot(run: RunState | null): StreamSnapshot {
  if (!run) return emptyLive

  const now = performance.now()
  const elapsed =
    run.started && run.startedAtPerf !== null ? Math.max((now - run.startedAtPerf) / 1000, 0) : 0
  const tapCount = run.metrics.eventCount + heldCount(run.held)
  const metricTapCount = run.metrics.eventCount

  return {
    running: run.running,
    mode: run.mode,
    limit: run.limit,
    elapsed: round(elapsed),
    tapCount,
    bpm: round(metricTapCount > 0 ? calculateBpmFromMetrics(run.metrics) : 0),
    unstableRate: round(calculateUnstableRateFromMetrics(run.metrics)),
  }
}

function stopTimers() {
  if (liveTimer !== null) clearInterval(liveTimer)
  if (chartTimer !== null) clearInterval(chartTimer)
  if (autoStopTimer !== null) clearTimeout(autoStopTimer)
  liveTimer = null
  chartTimer = null
  autoStopTimer = null
}

type State = {
  run: RunState | null
  chartEvents: RunState["events"]
  live: StreamSnapshot
  history: StreamResult[]
  historyLoaded: boolean
  historyHasMore: boolean
  historyCursor: number | undefined
  historyLoadingMore: boolean
  historyTotal: number | null
  start: (mode: "time" | "clicks", limit: number) => void
  stop: () => void
  recordKeyPress: (event: KeyEvent) => void
  recordKeyRelease: (event: KeyEvent) => void
  loadHistory: () => Promise<void>
  loadMoreHistory: () => Promise<void>
  clearHistory: () => Promise<void>
  removeHistory: (id: string) => Promise<void>
  addHistory: (result: StreamResult) => Promise<void>
}

export const useStreamStats = create<State>((set, get) => ({
  run: null,
  chartEvents: [],
  live: emptyLive,
  history: [],
  historyLoaded: false,
  historyHasMore: false,
  historyCursor: undefined,
  historyLoadingMore: false,
  historyTotal: null,

  loadHistory: async () => {
    set({ historyLoaded: false, historyHasMore: false, historyCursor: undefined, historyTotal: null })
    try {
      const page = await readHistoryOnScroll()
      set({ history: page.history, historyHasMore: page.hasMore, historyCursor: page.nextCursor, historyTotal: page.total, historyLoaded: true })
    } catch (error) {
      set({ historyLoaded: true })
      throw error
    }
  },

  loadMoreHistory: async () => {
    const state = get()
    if (!state.historyHasMore || state.historyLoadingMore || state.historyCursor === undefined) return
    set({ historyLoadingMore: true })
    try {
      const page = await readHistoryOnScroll(500, state.historyCursor)
      set((current) => ({
        history: [...current.history, ...page.history],
        historyHasMore: page.hasMore,
        historyCursor: page.nextCursor,
        historyLoadingMore: false,
      }))
    } catch (error) {
      set({ historyLoadingMore: false })
      throw error
    }
  },

  start: (mode, limit) => {
    stopTimers()
    const run = createRun(mode, limit)
    set({ run, chartEvents: [], live: createSnapshot(run) })
    liveTimer = window.setInterval(() => {
      const current = get().run
      if (current) set({ live: createSnapshot(current) })
    }, LIVE_UPDATE_MS)
    chartTimer = window.setInterval(() => {
      const current = get().run
      if (current) set({ chartEvents: current.events })
    }, CHART_UPDATE_MS)
  },

  stop: async () => {
    const run = get().run
    if (!run) return
    stopTimers()
    const completed = finalize(run)
    const result = buildResult(completed, { ...useKeyBindings.getState().bindings })
    set({ run: null, chartEvents: completed.events, live: createSnapshot(completed) })

    if (result) {
      await writeHistoryItem(result)
      set((state) => ({ history: [result, ...state.history] }))
    }
  },

  recordKeyPress: (event) => {
    const run = get().run
    if (!run?.running) return
    const wasStarted = run.started
    const updated = pressKey(run, event)
    set({ run: updated, live: createSnapshot(updated) })

    if (!wasStarted && updated.started && updated.mode === "time") {
      autoStopTimer = window.setTimeout(() => {
        const current = get().run
        if (!current) return

        const expired = { ...current, acceptingInput: false }
        if (heldCount(expired.held) === 0) {
          void get().stop()
        } else {
          set({ run: expired, live: createSnapshot(expired) })
        }
      }, updated.limit * 1000)
    }
    if (!updated.running) void get().stop()
  },

  recordKeyRelease: (event) => {
    const run = get().run
    if (!run) return
    const updated = releaseKey(run, event)
    set({ run: updated, live: createSnapshot(updated) })
    if (!updated.acceptingInput && heldCount(updated.held) === 0) {
      void get().stop()
    }
  },

  removeHistory: async (id) => {
    await removeHistoryItem(id)
    set((state) => {
      const exists = state.history.some((result) => result.id === id)
      return {
        history: state.history.filter((result) => result.id !== id),
        historyTotal:
          state.historyTotal === null
            ? null
            : Math.max(0, state.historyTotal - (exists ? 1 : 0)),
      }
    })
  },

  clearHistory: async () => {
    await clearStore("streamResults")
    set({ history: [], historyTotal: 0, historyHasMore: false, historyCursor: undefined })
  },

  addHistory: async (result) => {
    const sharedResult = { ...result, shared: true }
    await writeHistoryItem(sharedResult)
    set((state) => ({ history: [sharedResult, ...state.history], historyTotal: (state.historyTotal ?? state.history.length) + 1 }))
  },
}))