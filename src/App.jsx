import { useEffect, useState } from 'react'
import BottomNav from './components/BottomNav'
import TransactionSheet from './components/TransactionSheet'
import Home from './pages/Home'
import History from './pages/History'
import Stats from './pages/Stats'
import Settings from './pages/Settings'
import { FinanceProvider, useFinance } from './context/FinanceContext'
import { ThemeProvider } from './context/ThemeContext'
import { isConfigured, keyKind, supabaseHost } from './lib/supabase'

/** Terjemahkan pesan error umum menjadi petunjuk perbaikan. */
function diagnose(msg = '') {
  const m = msg.toLowerCase()
  if (m.includes('invalid api key') || m.includes('no api key') || m.includes('jwt'))
    return 'Key tidak cocok dengan project. Salin ulang "anon public" / "publishable" key dari project yang SAMA dengan URL di atas, simpan di Vercel/Netlify, lalu Redeploy.'
  if (m.includes('secret api key') || keyKind.startsWith('SECRET'))
    return 'Anda memakai secret key. Ganti dengan anon/publishable key, lalu Redeploy.'
  if (m.includes('does not exist') || m.includes('could not find the table') || m.includes('schema cache'))
    return 'Tabel/fungsi tidak ditemukan di project ini. Kemungkinan schema.sql dijalankan di project Supabase lain, atau gagal di tengah. Cek nama project di atas, jalankan ulang schema.sql, lalu "Coba lagi".'
  if (m.includes('permission denied'))
    return 'Hak akses anon belum ada. Jalankan ulang seluruh schema.sql (bagian 6 berisi GRANT), lalu "Coba lagi".'
  if (m.includes('failed to fetch') || m.includes('load failed') || m.includes('network'))
    return 'Tidak bisa menghubungi Supabase. Periksa VITE_SUPABASE_URL (harus https://xxxx.supabase.co), pastikan project tidak sedang di-pause, lalu Redeploy.'
  return 'Kirimkan pesan error di atas untuk dibantu diagnosis.'
}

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
        <p className="error-box">{error}</p>
        <p className="small">{diagnose(error)}</p>
        <dl className="kv diag">
          <div>
            <dt>Project Supabase</dt>
            <dd>{supabaseHost}</dd>
          </div>
          <div>
            <dt>Jenis key</dt>
            <dd>{keyKind}</dd>
          </div>
        </dl>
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
