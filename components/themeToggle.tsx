
"use client"

import { Moon, Sun, Monitor } from "lucide-react"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useHasHydrated } from "@/hooks/useHasHydrated"

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const mounted = useHasHydrated()

  if (!mounted) return null

  const themes = ["light", "dark", "system"] as const
  const currentIndex = themes.indexOf(theme as typeof themes[number])
  const nextTheme = themes[(currentIndex + 1) % themes.length]

  const icons = {
    light: Sun,
    dark: Moon,
    system: Monitor,
  }

  const labels = {
    light: "Light",
    dark: "Dark",
    system: "System",
  }

  const Icon = icons[theme as keyof typeof icons] ?? Monitor
  const label = labels[theme as keyof typeof labels] ?? "System"

  return (
    <TooltipProvider>
      <Tooltip delayDuration={50}>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 rounded-md text-foreground/75"
            onClick={() => setTheme(nextTheme)}
            aria-label={label}
          >
            <Icon className="size-5" />
            <span className="sr-only">Toggle theme</span>
          </Button>
        </TooltipTrigger>

        <TooltipContent side="left" translate="yes">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
