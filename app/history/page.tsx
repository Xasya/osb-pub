"use client"

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Trash2 } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import { Button } from "@/components/ui/button"

import { useStreamStats, type StreamResult } from "@/stream"

import Charts from "@/components/charts/Charts"
import { useSharedResult } from "@/hooks/useSharedResult"

import EmptyHistory from "@/components/history/EmptyHistory"
import { HistoryResults } from "@/components/history/HistoryResults"
import { ResultDetail } from "@/components/history/ResultDetail"

function HistoryPage() {
  const router = useRouter()

  const history = useStreamStats((state) => state.history)
  const stop = useStreamStats((s) => s.stop)
  const historyLoaded = useStreamStats((state) => state.historyLoaded)
  const loadMoreHistory = useStreamStats((state) => state.loadMoreHistory)
  const historyHasMore = useStreamStats((state) => state.historyHasMore)
  const historyTotal = useStreamStats((state) => state.historyTotal)
  const clearHistory = useStreamStats((state) => state.clearHistory)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [scrollToId, setScrollToId] = useState<string | null>(null)

  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [hovered, setHovered] = useState(false)

  const [isLoading, setIsLoading] = useState(true)
  const stopRequestedRef = useRef(false)

  const handleResolvedShare = useCallback((result: StreamResult) => {
    setSelectedId(result.id)
    setScrollToId(result.id)
  }, [])
  const { sharedResult } = useSharedResult({ onResolved: handleResolvedShare })

  useEffect(() => {
    if (!historyLoaded || stopRequestedRef.current) return
    stopRequestedRef.current = true

    stop()
      .catch((error) => {
        console.error(error)
        toast.error("Error stopping benchmark")
      })
      .finally(() => setIsLoading(false))
  }, [historyLoaded, stop])

  const selectedResult = useMemo(() => {
    if (
      sharedResult &&
      selectedId === sharedResult.id &&
      !history.some((result) => result.id === sharedResult.id)
    ) {
      return sharedResult
    }
    return history.find((result) => result.id === selectedId) ?? sharedResult ?? history[0] ?? null
  }, [history, selectedId, sharedResult])

  const handleSelectResult = useCallback((id: string) => setSelectedId(id), [])

  useEffect(() => {
    if (!selectedId && selectedResult) {
      setSelectedId(selectedResult.id)
    }
  }, [selectedId, selectedResult])

  const removeHistory = useStreamStats((state) => state.removeHistory)

  const handleRemove = useCallback(async () => {
    if (!selectedResult) return

    await removeHistory(selectedResult.id)

    if (selectedResult.id === sharedResult?.id) {
      setSelectedId(null)
    }
  }, [removeHistory, selectedResult, sharedResult])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ opacity: { duration: 0.25 } }}
      className="max-h-dvh flex flex-col overflow-hidden"
    >
      <div className="h-16 border-b border-foreground/10 py-4">
        <div className="flex justify-between gap-4 pl-6 pr-4">
          <button
            className="text-2xl font-bold text-foreground transition-colors cursor-pointer relative h-full min-w-22"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={() => router.push("/")}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={hovered ? "Home" : "history"}
                initial={{ x: -4, opacity: 0.2, filter: "blur(4px)" }}
                animate={{ x: 0, opacity: 1, filter: "blur(0px)" }}
                exit={{ x: 4, opacity: 0.2, filter: "blur(4px)" }}
                transition={{ delay: 0.05, duration: 0.1 }}
                className="absolute"
              >
                {hovered ? "Home" : "History"}
              </motion.div>
            </AnimatePresence>
            <span className="invisible">{hovered ? "Home" : "History"}</span>
          </button>

          {selectedResult && (
            <ResultDetail
              result={selectedResult}
              sharedResult={sharedResult}
              onDelete={handleRemove}
            />
          )}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {!isLoading && !selectedResult ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <EmptyHistory />
          </motion.div>
        ) : (
          <motion.div
            key="results"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}

            className="grid flex-1 overflow-hidden grid-cols-[300px_minmax(0,1fr)]"
          >
            <aside className="flex flex-col overflow-hidden border-foreground/10 py-4 border-r">
              {history.length > 0 ? (
                <div className="mb-2 w-full px-4">
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      className="flex-1 bg-destructive/30! hover:bg-destructive/40! pr-1"
                      onClick={() => setClearConfirmOpen((v) => !v)}
                    >
                      <Trash2 className="size-4" />
                      Clear all
                    </Button>
                    <span className="ml-auto flex min-w-7 items-center justify-center rounded-md bg-muted border border-foreground/10 px-2 my-px text-sm font-bold">
                      {historyTotal ?? history.length}
                    </span>
                  </div>

                  <AnimatePresence initial={false}>
                    {clearConfirmOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0, y: -4 }}
                        animate={{ height: "auto", opacity: 1, y: 0 }}
                        exit={{ height: 0, opacity: 0, y: -4 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <div className="mt-2 rounded-lg border border-accent/20 bg-destructive/5 p-3">
                          <div className="mb-3">
                            <p className="text-sm font-medium">Clear history?</p>

                            <p className="mt-1 text-xs text-muted-foreground">
                              This will delete all results.
                            </p>
                          </div>

                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-1"
                              onClick={() => setClearConfirmOpen(false)}
                            >
                              Cancel
                            </Button>

                            <Button
                              variant="destructive"
                              size="sm"
                              className="flex-1"
                              onClick={() => {
                                clearHistory()
                                setClearConfirmOpen(false)
                              }}
                            >
                              <Trash2 className="size-3.5" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : null}

              <HistoryResults
                history={history}
                sharedResult={sharedResult}
                scrollToId={scrollToId}
                selectedId={selectedResult?.id ?? null}
                onSelect={handleSelectResult}
                onReachEnd={() => { if (historyHasMore) void loadMoreHistory().catch(console.error) }}
              />
            </aside>

            <section className="h-full overflow-y-auto overflow-x-hidden py-3 px-1.5 mx-1.5">
              {selectedResult ? <Charts events={selectedResult.events} /> : null}
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default memo(HistoryPage)
