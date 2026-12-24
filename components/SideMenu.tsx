"use client"

import { usePathname } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { History, PanelLeftClose, PanelLeftOpen } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import Settings from "@/components/Settings"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ThemeToggle } from "@/components/themeToggle"

import { useSettings } from "@/providers/settings-provider"
import { useDevice } from "@/hooks/useDevice"

const menuItems = [
  {
    href: "/history",
    label: "History",
    icon: <History />,
  },
]

export function SideMenu() {
  const { width } = useDevice()
  const pathname = usePathname()

  const { settings, updateSettings } = useSettings()
  const sidebar = settings.sidebar.visible && width > 1080

  if (width < 540) return

  return (
    <motion.aside
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ opacity: { duration: 0.25 } }}
      className="w-16 border-l border-foreground/5"
    >
      <div className="flex h-full flex-col items-center gap-2 pt-6 pb-2">
        <Link
          href="/"
          className="flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-xl text-xs"
        >
          <Image
            width={40}
            height={40}
            src="/logo.png"
            alt="Logo"
            loading="eager"
          />
        </Link>

        <Separator className="w-10" />

        <div className="flex flex-col items-center gap-2">
          {menuItems.map(({ href, label, icon }) => (
            <Tooltip key={href} delayDuration={300}>
              <TooltipTrigger asChild>
                <Button
                  asChild
                  variant={pathname === href ? "activePink" : "outline"}
                  className={pathname === href ? "h-10 w-10 cursor-pointer text-foreground" : "h-10 w-10 cursor-pointer"}
                >
                  <Link href={href}>{icon}</Link>
                </Button>
              </TooltipTrigger>

              <TooltipContent side="left">{label}</TooltipContent>
            </Tooltip>
          ))}
        </div>

        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            layout
            className="mt-auto flex flex-col items-center gap-2"
            transition={{
              layout: {
                type: "spring",
                stiffness: 350,
                damping: 30,
              },
            }}
          >
            <motion.div layout>
              <Settings />
            </motion.div>

            {/* <motion.div layout>
              <ThemeToggle />
            </motion.div> */}

            {pathname !== "/history" && (
              <>
                <motion.div layout>
                  <Separator className="h-1 w-8 rounded-xl" />
                </motion.div>

                <motion.div layout>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => updateSettings({ sidebar: { visible: !sidebar } })}
                    className="h-10 w-10 rounded-md text-foreground/75"
                    aria-label={sidebar ? "Свернуть левую панель" : "Развернуть левую панель"}
                    aria-pressed={sidebar}
                    disabled={width < 1080}
                  >
                    {sidebar ? (
                      <PanelLeftClose className="size-5" />
                    ) : (
                      <PanelLeftOpen className="size-5" />
                    )}
                  </Button>
                </motion.div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.aside>
  )
}
