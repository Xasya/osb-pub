import type { ReactNode } from "react"

export function ChartContainer({
  title,
  children,
  headerAction,
}: {
  title?: string
  children: ReactNode
  headerAction?: ReactNode
}) {
  return (
    <section className="flex min-h-80 min-w-0 flex-col rounded-2xl border border-white/10 bg-white/5 p-4">
      {(title || headerAction) && (
        <div className="flex min-w-0 items-center justify-between">
          {title && <p className="min-w-0 text-sm font-semibold text-accent-foreground/75 ml-1">{title}</p>}
          {headerAction}
        </div>
      )}
      {children}
    </section>
  )
}

export function ChartContainerEmpty() {
  return (
    <div className="flex h-full min-h-55 items-center justify-center text-accent-foreground/50" >
      No data
    </div >
  )
}