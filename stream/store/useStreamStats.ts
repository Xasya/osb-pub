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
import { clearStore, type EntryPageCursor } from "@/stream/storage/indexedDB"
import { useKeyBindings } from "../../hooks/useKeyBindings"

const LIVE_UPDATE_MS = 75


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
let currentRun: RunState | null = null
let eventsVersion = 0
let publishedVersion = 0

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

function sameSnapshot(left: StreamSnapshot, right: StreamSnapshot): boolean {
  return (
    left.running === right.running &&
    left.mode === right.mode &&
    left.limit === right.limit &&
    left.elapsed === right.elapsed &&
    left.tapCount === right.tapCount &&
    left.bpm === right.bpm &&
    left.unstableRate === right.unstableRate
  )
}

function stopTimers() {
  if (liveTimer !== null) clearInterval(liveTimer)
  if (autoStopTimer !== null) clearTimeout(autoStopTimer)
  liveTimer = null
  autoStopTimer = null
}

type State = {
  run: RunState | null
  chartEvents: RunState["events"]
  live: StreamSnapshot
  history: StreamResult[]
  historyLoaded: boolean
  historyHasMore: boolean
  historyCursor: EntryPageCursor | undefined
  historyLoadingMore: boolean
  historyTotal: number | null
  start: (mode: "time" | "clicks", limit: number) => void
  stop: () => Promise<void>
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
      const page = await readHistoryOnScroll(500, state.historyCursor, state.historyTotal ?? undefined)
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
    currentRun = run
    eventsVersion = 0
    publishedVersion = 0
    set({ run, chartEvents: [], live: createSnapshot(run) })
    liveTimer = window.setInterval(() => {
      const current = currentRun
      if (!current) return
      const live = createSnapshot(current)
      const chartChanged = publishedVersion !== eventsVersion
      if (chartChanged) publishedVersion = eventsVersion
      if (chartChanged || !sameSnapshot(get().live, live)) {
        set({
          ...(chartChanged ? { chartEvents: current.events.slice() } : {}),
          ...(!sameSnapshot(get().live, live) ? { live } : {}),
        })
      }
    }, LIVE_UPDATE_MS)
  },

  stop: async () => {
    const run = currentRun
    if (!run) return
    currentRun = null
    stopTimers()
    const completed = finalize(run)
    const result = buildResult(completed, { ...useKeyBindings.getState().bindings })
    set({ run: null, chartEvents: completed.events, live: createSnapshot(completed) })

    if (result) {
      try {
        await writeHistoryItem(result)
        set((state) => ({
          history: [result, ...state.history],
          historyTotal: state.historyTotal === null ? null : state.historyTotal + 1,
        }))
      } catch (error) {
        console.error("Failed to save stream result", error)
      }
    }
  },

  recordKeyPress: (event) => {
    const run = currentRun
    if (!run?.running) return
    const wasStarted = run.started
    const updated = pressKey(run, event)
    if (updated === run) return
    Object.assign(run, updated)

    if (!wasStarted && updated.started && updated.mode === "time") {
      autoStopTimer = window.setTimeout(() => {
        const current = currentRun
        if (!current) return

        const expired = { ...current, acceptingInput: false }
        if (heldCount(expired.held) === 0) {
          void get().stop()
        } else {
          Object.assign(current, expired)
        }
      }, updated.limit * 1000)
    }
    if (!updated.running) void get().stop()
  },

  recordKeyRelease: (event) => {
    const run = currentRun
    if (!run) return
    const updated = releaseKey(run, event)
    if (updated === run) return
    Object.assign(run, updated)
    eventsVersion++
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