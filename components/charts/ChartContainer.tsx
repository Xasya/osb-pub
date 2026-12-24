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
    <section className="flex min-h-80 flex-col rounded-2xl border border-foreground/10 bg-foreground/5 p-4">
      {(title || headerAction) && (
        <div className="flex items-center justify-between">
          {title && <p className="text-sm font-semibold text-foreground/70 ml-1">{title}</p>}
          {headerAction}
        </div>
      )}
      {children}
    </section>
  )
}

export function ChartContainerEmpty() {
  return (
    <div className="flex h-full min-h-55 items-center justify-center text-foreground/50" >
      No data
    </div >
  )
}