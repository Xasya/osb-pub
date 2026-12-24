"use client"

import { useState } from "react"
import { Settings as SettingsIcon } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { cn } from "cn"
import { useSettings } from "@/providers/settings-provider"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "./ui/button"

export default function Settings() {
  const [open, setOpen] = useState(false)
  const { settings, updateSettings } = useSettings()

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      <Popover open={open} onOpenChange={setOpen}>
        <Tooltip delayDuration={300}>
          <PopoverTrigger asChild>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Settings"
                className={cn(
                  "w-10 h-10 rounded-md text-foreground/75",
                  open && "bg-accent/10 text-foreground z-50",
                )}
              >
                <SettingsIcon className="size-5.5 transition-all duration-200" />
              </Button>
            </TooltipTrigger>
          </PopoverTrigger>

          <TooltipContent side="left" translate="yes">
            Settings
          </TooltipContent>
        </Tooltip>

        <AnimatePresence>
          {open && (
            <PopoverContent
              forceMount
              translate="yes"
              side="left"
              align="end"
              sideOffset={8}
              asChild
              className={cn(
                "min-w-100 max-w-[calc(100vw-80rem)]",
                "max-h-[calc(100vh-20rem)]",
                "rounded-[2rem] border-8 border-accent/10",
                "bg-popover/80 shadow-4xl backdrop-blur-xl",
                "duration-0",
              )}
            >
              <motion.div
                drag
                dragElastic={0.08}
                dragConstraints={{
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                }}
                dragSnapToOrigin
                dragTransition={{
                  bounceStiffness: 1200,
                  bounceDamping: 15,
                }}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="flex flex-col text-foreground/80"
              >
                <div className="space-y-4">
                  <div className="mb-4 flex flex-col items-center">
                    <h2 className="text-xl font-semibold text-foreground">Settings</h2>
                  </div>

                  {/* <div className="space-y-4 bg-foreground/10 px-4 py-3 rounded-2xl">
                teto
              </div> */}

                  <div className="space-y-4 rounded-2xl bg-foreground/10 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-foreground/90">Shared chart tooltip</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.charts.sharedTooltip}
                        aria-label="Shared chart tooltip"
                        onClick={() =>
                          updateSettings({
                            charts: { sharedTooltip: !settings.charts.sharedTooltip },
                          })
                        }
                        className={cn(
                          "relative h-6 w-11 rounded-full transition-colors duration-200",
                          settings.charts.sharedTooltip ? "bg-accent/80" : "bg-foreground/10",
                        )}
                      >
                        <motion.span
                          className={cn(
                            "absolute top-1 flex size-4 items-center justify-center rounded-full bg-foreground shadow-sm",
                            settings.charts.sharedTooltip ? "left-6" : "left-1",
                          )}
                          layout
                          transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        />
                      </button>
                    </div>
                  </div>

                  {/* cursor */}
                  <div className="space-y-4 bg-foreground/10 px-4 py-3 rounded-2xl">
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-foreground/90">Show osu!lazer cursor</span>
                        <span className="text-sm text-foreground/60">I love it</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            cursor: { ...settings.cursor, visible: !settings.cursor.visible },
                          })
                        }
                        className={cn(
                          "relative h-6 w-11 rounded-full transition-colors duration-200",
                          settings.cursor.visible ? "bg-accent/80" : "bg-foreground/10",
                        )}
                      >
                        <motion.span
                          className={cn(
                            "absolute top-1 flex size-4 items-center justify-center rounded-full bg-foreground shadow-sm",
                            settings.cursor.visible ? "left-6" : "left-1",
                          )}
                          layout
                          transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        />
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-foreground/90">Cursor Size</span>
                        </div>
                        <span className="text-sm text-foreground/60">{settings.cursor.size}px</span>
                      </div>
                      <input
                        type="range"
                        min="12"
                        max="30"
                        value={settings.cursor.size}
                        onChange={(e) =>
                          updateSettings({
                            cursor: { ...settings.cursor, size: parseInt(e.target.value) },
                          })
                        }
                        disabled={!settings.cursor.visible}
                        className={cn(
                          "w-full h-2 rounded-full appearance-none cursor-pointer",
                          "bg-foreground/10",
                          "transition-all duration-200",
                          settings.cursor.visible ? "opacity-100" : "opacity-50 cursor-not-allowed",
                        )}
                        style={(() => {
                          const progress = ((settings.cursor.size - 12) / (30 - 12)) * 100

                          return {
                            background: /* css */ `linear-gradient(
                        to right,
                        var(--accent) 0%,
                        var(--accent) ${progress}%,
                        color-mix(in oklab, var(--foreground) 10%, transparent) ${progress}%,
                        color-mix(in oklab, var(--foreground) 10%, transparent) 100%
                      )`,
                          }
                        })()}
                      />
                    </div>
                  </div>

                </div>
              </motion.div>
            </PopoverContent>
          )}
        </AnimatePresence>
      </Popover>
    </>
  )
}
