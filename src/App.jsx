import { useEffect, useState } from 'react'
import BottomNav from './components/BottomNav'
import TransactionSheet from './components/TransactionSheet'
import Home from './pages/Home'
import History from './pages/History'
import Stats from './pages/Stats'
import Settings from './pages/Settings'
import { FinanceProvider, useFinance } from './context/FinanceContext'
import { ThemeProvider } from './context/ThemeContext'
import { isConfigured } from './lib/supabase'

function SetupNotice() {
  return (
    <div className="setup">
      <h1>⚙️ Konfigurasi Supabase belum ada</h1>
      <p>
        Isi variabel <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di file <code>.env</code>{' '}
        (lokal) atau di Environment Variables Vercel/Netlify, lalu build ulang.
      </p>
    </div>
  )
}

function Toast() {
  const { toast } = useFinance()
  if (!toast) return null
  return (
    <div key={toast.id} className={`toast toast-${toast.kind}`} role="status">
      {toast.message}
    </div>
  )
}

function Shell() {
  const { loading, error, accounts, refresh, editor, openEditor, closeEditor } = useFinance()
  const [tab, setTab] = useState('home')
  const [params, setParams] = useState(null)

  const navigate = (next, p = null) => {
    setParams(p)
    setTab(next)
  }

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, params])

  if (loading) {
    return (
      <div className="splash">
        <div className="spinner" />
        <p>Memuat data…</p>
      </div>
    )
  }

  if (error && accounts.length === 0) {
    return (
      <div className="setup">
        <h1>Gagal memuat data</h1>
        <p className="muted">{error}</p>
        <p className="small">
          Pastikan file <code>supabase/schema.sql</code> sudah dijalankan di Supabase SQL Editor dan key yang dipakai benar.
        </p>
        <button type="button" className="btn btn-primary" onClick={refresh}>
          Coba lagi
        </button>
      </div>
    )
  }

  return (
    <div className="app">
      <main className="content">
        {tab === 'home' && <Home onNavigate={navigate} />}
        {tab === 'history' && <History key={params?.accountId || 'all'} params={params} />}
        {tab === 'stats' && <Stats />}
        {tab === 'settings' && <Settings />}
      </main>
      <BottomNav tab={tab} onChange={(t) => navigate(t)} onAdd={() => openEditor({})} />
      {editor && <TransactionSheet initial={editor} onClose={closeEditor} />}
      <Toast />
    </div>
  )
}

export default function App() {
  if (!isConfigured) return <SetupNotice />
  return (
    <ThemeProvider>
      <FinanceProvider>
        <Shell />
      </FinanceProvider>
    </ThemeProvider>
  )
}
