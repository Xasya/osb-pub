"use client"

import { useDevice } from "@/hooks/useDevice"
import { Button } from "@/components/ui/button"

export function MinimalPageSize({
  children,
}: {
  children: React.ReactNode
}) {
  const { width } = useDevice()
  const MIN_WIDTH = 1070
  const PROGRESS_START = 400
  const currentWidth = width ?? 0
  const isMin = currentWidth >= MIN_WIDTH

  if (currentWidth === 0) return null

  return (
    <>
      {!isMin ? (
        <main className="flex min-h-screen w-dvw items-center justify-center text-foreground p-6">
          <div className="text-center">
            <h1 className="text-2xl font-semibold mb-6">Window is too narrow</h1>

            <div className="text-foreground/50 text-sm">
              Current width: <span className="text-foreground font-mono">{currentWidth}</span> /{" "}
              {MIN_WIDTH}
            </div>

            <div className="mt-4 h-2 w-64 bg-foreground/10 rounded-full overflow-hidden mx-auto">
              <div
                className="h-full bg-foreground/60 transition-all duration-25"
                style={{
                  width: `${Math.max(((currentWidth - PROGRESS_START) / (MIN_WIDTH - PROGRESS_START)) * 100, 0)}%`,
                }}
              />
            </div>

            <Button className="mt-8" variant="outline" onClick={() => window.history.back()}>
              Home
            </Button>

          </div>
        </main>
      ) : (
        children
      )}
    </>
  )
}
