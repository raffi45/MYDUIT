import { createContext, useContext, useEffect, useState } from 'react'

// Catatan: hanya preferensi TAMPILAN yang disimpan di localStorage.
// Data keuangan 100% berada di Supabase.
const KEY = 'ui-theme'
const ThemeContext = createContext(null)

function readPref() {
  try {
    return localStorage.getItem(KEY) || 'system'
  } catch {
    return 'system'
  }
}

export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(readPref)
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches,
  )

  useEffect(() => {
    if (!window.matchMedia) return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e) => setSystemDark(e.matches)
    if (mq.addEventListener) mq.addEventListener('change', onChange)
    else mq.addListener(onChange)
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange)
      else mq.removeListener(onChange)
    }
  }, [])

  const theme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b1020' : '#f3f5fa')
  }, [theme])

  const setPreference = (p) => {
    setPreferenceState(p)
    try {
      localStorage.setItem(KEY, p)
    } catch {
      /* mode private Safari: abaikan */
    }
  }

  const toggle = () => setPreference(theme === 'dark' ? 'light' : 'dark')

  return (
    <ThemeContext.Provider value={{ theme, preference, setPreference, toggle }}>{children}</ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
