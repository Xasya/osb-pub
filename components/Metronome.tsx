"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { Metronome as MetronomeIcon, MousePointerClick, Pause, Play } from "lucide-react"
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover"
import { cn } from "cn"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { motion } from "motion/react"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/providers/settings-provider"
import { useDevice } from "@/hooks/useDevice"

interface MetronomeProps {
  onBeatChange?: (isBeat: boolean) => void
  onPlayingChange?: (isPlaying: boolean) => void
}

const TAP_RESET_MS = 2000
const TAP_MAX_SAMPLES = 8
const SUBDIVISIONS = [1, 2, 3, 4] as const

export default function Metronome({ onBeatChange, onPlayingChange }: MetronomeProps) {
  const { isMobile } = useDevice()
  const { settings, updateSettings } = useSettings()
  const metronomeSettings = settings.metronome
  const bpm = metronomeSettings.bpm
  const volume = metronomeSettings.volume
  const beatsPerMeasure = metronomeSettings.beatsPerMeasure
  const subdivision = metronomeSettings.subdivision
  const accentedBeats = new Set(metronomeSettings.accentedBeats)
  const setBpm = (value: number | ((current: number) => number)) =>
    updateSettings({ metronome: { bpm: typeof value === "function" ? value(bpm) : value } })
  const setVolume = (value: number) => updateSettings({ metronome: { volume: value } })
  const setBeatsPerMeasure = (value: number | ((current: number) => number)) =>
    updateSettings({
      metronome: { beatsPerMeasure: typeof value === "function" ? value(beatsPerMeasure) : value },
    })
  const setSubdivision = (value: 1 | 2 | 3 | 4) =>
    updateSettings({ metronome: { subdivision: value } })
  const setAccentedBeats = (value: (current: Set<number>) => Set<number>) =>
    updateSettings({ metronome: { accentedBeats: Array.from(value(accentedBeats)) } })
  const [isPlaying, setIsPlaying] = useState(false)
  const [isBeat, setIsBeat] = useState(false)
  const [currentBeat, setCurrentBeat] = useState(0)
  const [tapFlash, setTapFlash] = useState(false)

  // Редактирование BPM даблтапом
  const [isEditingBpm, setIsEditingBpm] = useState(false)
  const [bpmDraft, setBpmDraft] = useState(String(bpm))
  const bpmInputRef = useRef<HTMLInputElement>(null)
  const lastTapOnBpmRef = useRef(0)

  // Рефы дублируют состояние, чтобы планировщик всегда читал актуальные
  // значения, даже если сам он ни разу не пересоздавался
  const bpmRef = useRef(bpm)
  const volumeRef = useRef(volume)
  const beatsPerMeasureRef = useRef(beatsPerMeasure)
  const subdivisionRef = useRef(subdivision)
  const accentedBeatsRef = useRef(accentedBeats)
  const tapTimesRef = useRef<number[]>([])

  useEffect(() => {
    bpmRef.current = bpm
  }, [bpm])
  useEffect(() => {
    volumeRef.current = volume
  }, [volume])
  useEffect(() => {
    beatsPerMeasureRef.current = beatsPerMeasure
  }, [beatsPerMeasure])
  useEffect(() => {
    subdivisionRef.current = subdivision
  }, [subdivision])
  useEffect(() => {
    accentedBeatsRef.current = accentedBeats
  }, [accentedBeats])

  const audioContextRef = useRef<AudioContext | null>(null)

  const nextNoteTimeRef = useRef(0)
  const currentBeatRef = useRef(0)
  const currentSubRef = useRef(0)
  const timerIDRef = useRef<number | null>(null)
  const lookahead = 25 // мс между проходами планировщика
  const scheduleAheadTime = 0.1 // на сколько секунд вперёд планируем звук

  const scheduleNote = useCallback(
    (beatNumber: number, subIndex: number, time: number) => {
      const ctx = audioContextRef.current
      if (!ctx) return

      const isMainBeat = subIndex === 0
      const isAccent = isMainBeat && accentedBeatsRef.current.has(beatNumber)

      const osc = ctx.createOscillator()
      const gainNode = ctx.createGain()
      osc.connect(gainNode)
      gainNode.connect(ctx.destination)

      osc.frequency.value = isAccent ? 1000 : 800
      gainNode.gain.value = volumeRef.current * (isAccent ? 0.5 : 0.35)

      osc.start(time)
      osc.stop(time + 0.05)

      const delay = Math.max(0, (time - ctx.currentTime) * 1000)
      window.setTimeout(() => {
        if (isMainBeat) {
          setCurrentBeat(beatNumber)
          setIsBeat(true)
          onBeatChange?.(true)
          window.setTimeout(() => {
            setIsBeat(false)
            onBeatChange?.(false)
          }, 100)
        }
      }, delay)
    },
    [onBeatChange],
  )

  const scheduler = useCallback(() => {
    const ctx = audioContextRef.current
    if (!ctx) return

    while (nextNoteTimeRef.current < ctx.currentTime + scheduleAheadTime) {
      scheduleNote(currentBeatRef.current, currentSubRef.current, nextNoteTimeRef.current)

      const secondsPerBeat = 60.0 / bpmRef.current
      const secondsPerSub = secondsPerBeat / subdivisionRef.current
      nextNoteTimeRef.current += secondsPerSub

      currentSubRef.current += 1
      if (currentSubRef.current >= subdivisionRef.current) {
        currentSubRef.current = 0
        currentBeatRef.current = (currentBeatRef.current + 1) % beatsPerMeasureRef.current
      }
    }
    timerIDRef.current = window.setTimeout(scheduler, lookahead)
  }, [scheduleNote])

  const start = useCallback(() => {
    if (timerIDRef.current !== null) return

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext()
    }
    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume()
    }

    currentBeatRef.current = 0
    currentSubRef.current = 0
    setCurrentBeat(0)
    nextNoteTimeRef.current = audioContextRef.current.currentTime + 0.1
    scheduler()
    setIsPlaying(true)
    onPlayingChange?.(true)
  }, [scheduler, onPlayingChange])

  const stop = useCallback(() => {
    if (timerIDRef.current) {
      window.clearTimeout(timerIDRef.current)
      timerIDRef.current = null
    }
    setIsPlaying(false)
    setIsBeat(false)
    onPlayingChange?.(false)
    onBeatChange?.(false)
  }, [onPlayingChange, onBeatChange])

  const toggle = useCallback(() => {
    if (isPlaying) stop()
    else start()
  }, [isPlaying, start, stop])

  useEffect(() => {
    return () => {
      if (timerIDRef.current) window.clearTimeout(timerIDRef.current)
      audioContextRef.current?.close()
    }
  }, [])

  // Tap Tempo: считаем средний интервал между последними нажатиями,
  // серия сбрасывается, если пауза между тапами больше 2 секунд
  const handleTap = useCallback(() => {
    const now = performance.now()
    const times = tapTimesRef.current

    if (times.length > 0 && now - times[times.length - 1] > TAP_RESET_MS) {
      times.length = 0
    }

    times.push(now)
    if (times.length > TAP_MAX_SAMPLES) times.shift()

    if (times.length >= 2) {
      const intervals: number[] = []
      for (let i = 1; i < times.length; i++) {
        intervals.push(times[i] - times[i - 1])
      }
      const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length
      const newBpm = Math.round(60000 / avgMs)
      setBpm(Math.min(480, Math.max(40, newBpm)))
    }

    setTapFlash(true)
    window.setTimeout(() => setTapFlash(false), 100)
  }, [])

  // даблтап по цифре BPM открывает поле ввода
  const handleBpmTap = useCallback(() => {
    const now = performance.now()
    if (now - lastTapOnBpmRef.current < 300) {
      setBpmDraft(String(bpm))
      setIsEditingBpm(true)
    }
    lastTapOnBpmRef.current = now
  }, [bpm])

  useEffect(() => {
    if (isEditingBpm) bpmInputRef.current?.focus()
  }, [isEditingBpm])

  const commitBpmDraft = () => {
    const parsed = parseInt(bpmDraft, 10)
    if (!Number.isNaN(parsed)) {
      setBpm(Math.min(2000, Math.max(20, parsed)))
    }
    setIsEditingBpm(false)
  }

  function calculateSubdivisions(bpm: number) {
    return {
      1: bpm / 4,
      2: bpm / 2,
      3: bpm / 1.5,
      4: bpm,
    };
  }

  if (isMobile) return

  return (
    <Popover>
      <Tooltip delayDuration={500}>
        <PopoverTrigger asChild>
          <TooltipTrigger asChild>
            <button
              onContextMenu={(e) => {
                e.preventDefault()
                toggle()
              }}
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                "bg-foreground/5 transition-all duration-150",
                "hover:bg-foreground/10",
                isPlaying ? "text-accent ring ring-accent/40" : "text-foreground/50 hover:text-foreground",
              )}
            >
              <MetronomeIcon className="h-5 w-5" />
            </button>
          </TooltipTrigger>
        </PopoverTrigger>
        <TooltipContent side="top">Metronome</TooltipContent>
      </Tooltip>

      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-[min(92vw,24rem)] max-w-[24rem] border-foreground/5 bg-popover/95 backdrop-blur-lg p-6 shadow-2xl overflow-hidden rounded-2xl duration-0"
        asChild
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.15 }}

          drag
          dragElastic={0.08}
          dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
          dragSnapToOrigin={true}
          dragTransition={{ bounceStiffness: 1200, bounceDamping: 15 }}

          className="flex flex-col gap-6 bg-transparent text-foreground/80"
        >
          <div className="flex items-center justify-end gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTap}
                className={cn(
                  "h-9 px-4 flex items-center justify-center gap-1.5 rounded-full border text-sm font-medium transition-all bg-foreground/5 dashboard-btn",
                  tapFlash
                    ? "border-pink-500/50 bg-pink-500/10 text-accent"
                    : "border-foreground/10 text-foreground/70 hover:border-foreground/20",
                )}
              >
                Click
                <MousePointerClick size={16} fill="currentColor" />
              </button>

              <button
                type="button"
                onClick={toggle}
                className={cn(
                  "h-9 w-9 flex items-center justify-center rounded-full transition-all bg-foreground/5 text-foreground/70 border border-foreground/10 hover:border-foreground/20",
                  isPlaying && "border-pink-500/40 bg-pink-500/10 text-accent",
                )}
              >
                {isPlaying ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex flex-col items-center gap-2">
              <Button
                type="button"
                className="h-8 w-14 rounded-xl border border-foreground/10 bg-foreground/5 text-xs font-mono text-foreground/50 transition hover:border-foreground/20 hover:text-foreground"
                onClick={() => setBpm((v: number) => Math.max(20, v - 10))}
                disabled={bpm <= 20}
              >
                -10
              </Button>
              <Button
                type="button"
                className="flex h-14 w-14 items-center justify-center rounded-2xl bg-foreground/5 text-2xl font-semibold text-foreground/90 shadow-lg transition hover:scale-105 hover:bg-foreground/10 active:scale-95"
                onClick={() => setBpm((v: number) => Math.max(20, v - 1))}
                disabled={bpm <= 20}
              >
                -
              </Button>
            </div>

            <div className="w-full overflow-hidden rounded-3xl px-2 py-6">
              <div className="flex flex-col items-center overflow-hidden">
                {isEditingBpm ? (
                  <input
                    ref={bpmInputRef}
                    type="number"
                    value={bpmDraft}
                    onChange={(e) => setBpmDraft(e.target.value)}
                    onBlur={commitBpmDraft}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitBpmDraft()
                      if (e.key === "Escape") setIsEditingBpm(false)
                    }}
                    className="w-full max-w-55 overflow-hidden border-b-2 border-pink-500 bg-transparent text-center text-5xl font-bold tabular-nums text-foreground outline-none sm:text-6xl md:text-7xl"
                  />
                ) : (
                  <span
                    onClick={handleBpmTap}
                    className="w-full max-w-55 cursor-pointer select-none overflow-hidden text-center text-5xl font-bold tracking-tight tabular-nums text-foreground transition hover:scale-105 sm:text-6xl md:text-7xl"
                  >
                    {bpm}
                  </span>
                )}

                <span className="mt-3 rounded-full bg-pink-500/10 px-4 py-1 text-[11px] font-medium uppercase tracking-[0.3em] text-accent">
                  BPM
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <Button
                type="button"
                className="h-8 w-14 rounded-xl border border-foreground/10 bg-foreground/5 text-xs font-mono text-foreground/50 transition hover:border-foreground/20 hover:text-foreground"
                onClick={() => setBpm((v: number) => Math.min(480, v + 10))}
                disabled={bpm >= 480}
              >
                +10
              </Button>

              <Button
                type="button"
                className="flex h-14 w-14 items-center justify-center rounded-2xl bg-foreground/5 text-2xl font-semibold text-foreground/90 shadow-lg transition hover:scale-105 hover:bg-foreground/10 active:scale-95"
                onClick={() => setBpm((v: number) => Math.min(480, v + 1))}
                disabled={bpm >= 480}
              >
                +
              </Button>
            </div>
          </div>

          <div className="flex gap-2 justify-center items-center">
            <Button
              type="button"
              onClick={() => setBeatsPerMeasure((v: number) => Math.max(1, v - 1))}
              className="h-9 w-9 rounded-lg border border-foreground/10 text-foreground/50 hover:text-foreground/80 bg-foreground/5 flex items-center justify-center text-lg transition-colors"
            >
              -
            </Button>

            <div className="flex gap-1.5 px-1">
              {Array.from({ length: beatsPerMeasure }).map((_, i) => {
                const isAccentSlot = accentedBeats.has(i)
                const isActiveBeat = i === currentBeat && isBeat && isPlaying
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setAccentedBeats((prev) => {
                        const next = new Set(prev)
                        if (next.has(i)) next.delete(i)
                        else next.add(i)
                        return next
                      })
                    }}
                    className={cn(
                      "h-4 w-4 rounded-sm transition-all duration-100 cursor-pointer",
                      isActiveBeat
                        ? "bg-pink-400 shadow-[0_0_8px_rgba(244,114,182,0.6)]"
                        : isAccentSlot
                          ? "bg-foreground/40"
                          : "bg-foreground/10",
                    )}
                  />
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => setBeatsPerMeasure((v: number) => Math.min(16, v + 1))}
              className="h-9 w-9 rounded-lg border border-foreground/10 text-foreground/50 hover:text-foreground/80 bg-foreground/5 flex items-center justify-center text-lg transition-colors"
            >
              +
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex flex-col space-y-2.5">
              <label className="text-xs font-medium text-foreground/50">Subdivision</label>
              <div className="grid grid-cols-4 gap-2">
                {SUBDIVISIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSubdivision(s)}
                    className={cn(
                      "flex flex-col py-6 h-10 rounded-xl text-sm font-semibold transition-all border items-center justify-center bg-foreground/5",
                      subdivision === s
                        ? "text-accent border-pink-500/50 bg-pink-500/2"
                        : "text-foreground/50 border-foreground/5 hover:border-foreground/10 hover:text-foreground/80",
                    )}
                  >
                    {s}
                    <span className="ml-1 text-[10px] opacity-60">
                      {Number(calculateSubdivisions(bpm)[s].toFixed(2))} <span>bpm</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-foreground/50">Volume</label>
                <span className="text-xs font-mono text-foreground/40">{Math.round(volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className={cn(
                  "h-2 w-full cursor-pointer appearance-none rounded-full",
                  "bg-foreground/10 transition-all duration-200",
                )}
                style={{
                  background: `linear-gradient(
                    to right,
                    var(--accent) 0%,
                    var(--accent) ${volume * 100}%,
                    color-mix(in oklab, var(--foreground) 10%, transparent) ${volume * 100}%,
                    color-mix(in oklab, var(--foreground) 10%, transparent) 100%
                  )`,
                }}
              />
            </div>
          </div>
        </motion.div>
      </PopoverContent>
    </Popover>
  )
}
