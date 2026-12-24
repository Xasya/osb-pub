"use client"

import { memo, useEffect, useState } from "react"
import { toast } from "sonner"

import { ChevronsLeftRightEllipsis, Copy } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"

import type { StreamResult } from "@/stream"

import { formatRawResult } from "./format"

export const RawDataDialog = memo(function RawDataDialog({ result }: { result: StreamResult }) {
  const [open, setOpen] = useState(false)
  const [formatted, setFormatted] = useState<{ result: StreamResult; text: string } | null>(null)

  useEffect(() => {
    if (!open) return

    const timeout = setTimeout(() => {
      setFormatted({ result, text: formatRawResult(result) })
    }, 0)

    return () => clearTimeout(timeout)
  }, [open, result])

  const rawData = formatted?.result === result ? formatted.text : null

  return (
    <Tooltip delayDuration={500}>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (!nextOpen) setFormatted(null)
        }}
      >
        <DialogTrigger asChild>
          <TooltipTrigger asChild>
            <Button variant="outline">
              <ChevronsLeftRightEllipsis />
            </Button>
          </TooltipTrigger>
        </DialogTrigger>

        <DialogContent
          className="min-w-[50dvw] h-[80vh] flex flex-col border border-accent/20 bg-background/60"
          style={{ backdropFilter: "blur(18px)" }}
          showCloseButton={false}
        >
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 px-2">
            <DialogTitle className="text-foreground">Json</DialogTitle>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => {
                navigator.clipboard.writeText(rawData ?? formatRawResult(result))
                toast.success("Raw data copied")
              }}
            >
              <Copy className="size-4 mr-1" />
              Copy
            </Button>
          </DialogHeader>
          <div className="flex-1 rounded-md bg-foreground/3 p-4 border border-foreground/10 text-left scrollbar-thin">
            <textarea
              aria-label="Raw JSON data"
              className="h-full w-full resize-none border-0 bg-transparent p-0 text-[16px] text-foreground/70 font-mono outline-none cursor-default"
              readOnly
              spellCheck={false}
              value={rawData ?? "Preparing raw data..."}
              wrap="off"
            />
          </div>
        </DialogContent>
      </Dialog>

      <TooltipContent side="bottom">Raw data</TooltipContent>
    </Tooltip>
  )
})

export default RawDataDialog
