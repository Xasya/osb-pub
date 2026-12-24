"use client"
import { useEffect } from "react"
import { Button } from "@/components/ui/button"

export default function Error({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center gap-6 px-6 font-torus-bold">
      <div className="text-center">
        <p className="mb-4 text-8xl font-medium text-[rgb(255,120,200)]">500</p>
        <h1 className="mb-2 text-3xl font-medium text-foreground">Something went wrong</h1>
        <p className="text-sm text-foreground/50">
          An unexpected error occurred. You can try again.
        </p>
      </div>
      <Button
        type="button"
        onClick={() => retry()}
        className="h-10 rounded-md bg-[#ec5fac] px-6 text-sm font-bold text-white hover:bg-[#d64e93]"
      >
        Try again
      </Button>
    </div>
  )
}
