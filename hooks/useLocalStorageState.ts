import { useEffect, useState } from "react"

export function useLocalStorageState<T>(key: string, initialValue: T) {
  const [mounted, setMounted] = useState(false)
  const [value, setValue] = useState<T>(initialValue)

  useEffect(() => {
    setMounted(true)
    try {
      const saved = localStorage.getItem(key)
      if (saved !== null) {
        setValue(JSON.parse(saved))
      }
    } catch {
      // ignore
    }
  }, [key])

  useEffect(() => {
    if (!mounted) return
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // ignore
    }
  }, [key, value, mounted])

  return [value, setValue] as const
}
