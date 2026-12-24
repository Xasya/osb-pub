"use client"
import { useStreamStats } from "@/stream"
import { cn } from "cn"

export default function Background() {
  const running = useStreamStats((state) => state.run?.running ?? false)

  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 overflow-hidden",
        running
          ? "bg-[rgba(255,25,150,0.05)] transition-colors duration-250 ease-in-out"
          : "bg-background",
      )}
    />
  )
}
