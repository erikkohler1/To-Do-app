import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const NowContext = createContext<Date>(new Date())

/**
 * The current time for the whole app, refreshed every 30 seconds and whenever
 * the app comes back to the front. Priorities, "Overdue" tags and the
 * calendar's "today" all follow it, so they update on their own as days pass.
 */
export function NowProvider({ children, fixedNow }: { children: ReactNode; fixedNow?: Date }) {
  const [now, setNow] = useState(() => fixedNow ?? new Date())

  useEffect(() => {
    if (fixedNow) return
    const update = () => setNow(new Date())
    const timer = window.setInterval(update, 30_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') update()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', update)
    }
  }, [fixedNow])

  return <NowContext.Provider value={fixedNow ?? now}>{children}</NowContext.Provider>
}

export function useNow(): Date {
  return useContext(NowContext)
}
