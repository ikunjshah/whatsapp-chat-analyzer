import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DARK, LIGHT, type Palette, type ThemeName } from './theme'

type Mode = ThemeName | 'system'

interface ThemeState {
  mode: Mode
  resolved: ThemeName
  palette: Palette
  setMode: (m: Mode) => void
}

const Ctx = createContext<ThemeState>({ mode: 'system', resolved: 'light', palette: LIGHT, setMode: () => {} })
const STORE = 'vaato.theme'

function systemTheme(): ThemeName {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(STORE) as Mode | null) ?? 'system')
  const [system, setSystem] = useState<ThemeName>(systemTheme)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => setSystem(mq.matches ? 'dark' : 'light')
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const resolved: ThemeName = mode === 'system' ? system : mode

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? DARK.paper : LIGHT.paper)
  }, [resolved])

  const value = useMemo<ThemeState>(
    () => ({
      mode,
      resolved,
      palette: resolved === 'dark' ? DARK : LIGHT,
      setMode: (m) => {
        setModeState(m)
        if (m === 'system') localStorage.removeItem(STORE)
        else localStorage.setItem(STORE, m)
      },
    }),
    [mode, resolved],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useTheme() {
  return useContext(Ctx)
}

export function usePalette(): Palette {
  return useContext(Ctx).palette
}
