import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import * as api from '../lib/api'

const FinanceContext = createContext(null)

export function FinanceProvider({ children }) {
  const [accounts, setAccounts] = useState([])
  const [settings, setSettings] = useState(null)
  const [budget, setBudget] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [version, setVersion] = useState(0) // dinaikkan → halaman memuat ulang transaksi
  const [hidden, setHidden] = useState(false) // sembunyikan nominal (hanya di memori)
  const [editor, setEditor] = useState(null) // { tx?, type?, preset? } | null
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  const notify = useCallback((message, kind = 'success') => {
    clearTimeout(toastTimer.current)
    setToast({ message, kind, id: Date.now() })
    toastTimer.current = setTimeout(() => setToast(null), 2800)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const step = (label, p) =>
        p.catch((e) => {
          throw new Error(`[${label}] ${e.message || e}`)
        })
      const [a, s, b] = await Promise.all([
        step('accounts', api.fetchAccounts()),
        step('weekly_settings', api.fetchSettings()),
        step('get_weekly_budget', api.fetchBudget()),
      ])
      setAccounts(a || [])
      setSettings(s)
      setBudget(b)
      setError(null)
    } catch (e) {
      setError(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  const reloadAll = useCallback(() => {
    setVersion((v) => v + 1)
    return refresh()
  }, [refresh])

  useEffect(() => {
    refresh()
  }, [refresh])

  // Sinkron antar perangkat: Realtime + muat ulang saat tab kembali aktif.
  useEffect(() => {
    let timer
    const debounced = () => {
      clearTimeout(timer)
      timer = setTimeout(reloadAll, 400)
    }
    const channel = supabase
      .channel('finance-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, debounced)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts' }, debounced)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'weekly_settings' }, debounced)
      .subscribe()

    const onVisible = () => {
      if (document.visibilityState === 'visible') debounced()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onVisible) // kembali dari bfcache Safari

    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onVisible)
    }
  }, [reloadAll])

  const accountMap = useMemo(() => Object.fromEntries(accounts.map((a) => [a.id, a])), [accounts])
  const accountByCode = useMemo(() => Object.fromEntries(accounts.map((a) => [a.code, a])), [accounts])
  const total = useMemo(() => accounts.reduce((s, a) => s + Number(a.current_balance || 0), 0), [accounts])

  const value = {
    accounts,
    accountMap,
    accountByCode,
    total,
    settings,
    budget,
    loading,
    error,
    version,
    refresh,
    reloadAll,
    hidden,
    toggleHidden: () => setHidden((h) => !h),
    editor,
    openEditor: (opts = {}) => setEditor(opts),
    closeEditor: () => setEditor(null),
    toast,
    notify,
  }

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
}

export const useFinance = () => useContext(FinanceContext)
