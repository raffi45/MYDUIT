import { useEffect, useState } from 'react'
import Header from '../components/Header'
import Money from '../components/Money'
import AmountInput from '../components/AmountInput'
import { IconDownload, IconRefresh } from '../components/Icons'
import { useFinance } from '../context/FinanceContext'
import { useTheme } from '../context/ThemeContext'
import * as api from '../lib/api'
import { exportCSV, exportExcel } from '../lib/export'
import { fmtDayLong, parseDateOnly } from '../lib/dates'

function AccountEditor({ account, onSaved }) {
  const { notify } = useFinance()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(account.name)
  const [color, setColor] = useState(account.color)
  const [initial, setInitial] = useState(Number(account.initial_balance))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setName(account.name)
    setColor(account.color)
    setInitial(Number(account.initial_balance))
  }, [account])

  const save = async () => {
    setSaving(true)
    try {
      await api.updateAccount(account.id, { name, color, initial_balance: initial })
      notify('Rekening diperbarui')
      setOpen(false)
      onSaved()
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="acc-row">
      <button type="button" className="acc-row-head" onClick={() => setOpen((o) => !o)}>
        <span className="acc-swatch" style={{ background: account.color }} />
        <span className="acc-row-main">
          <strong>{account.name}</strong>
          <small>
            Saldo awal <Money value={account.initial_balance} />
          </small>
        </span>
        <Money className="acc-row-bal" value={account.current_balance} />
      </button>
      {open && (
        <div className="acc-row-form">
          <label className="field">
            <span className="field-label">Nama</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </label>
          <div className="field">
            <span className="field-label">Saldo awal</span>
            <AmountInput size="md" value={initial} onChange={setInitial} ariaLabel="Saldo awal" />
            <span className="field-hint">Mengubah saldo awal menggeser saldo saat ini sebesar selisihnya.</span>
          </div>
          <label className="field">
            <span className="field-label">Warna kartu</span>
            <input className="input color-input" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
          <div className="row-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Settings() {
  const { accounts, accountMap, settings, budget, reloadAll, notify } = useFinance()
  const { preference, setPreference } = useTheme()
  const [limit, setLimit] = useState(Number(settings?.weekly_limit || 1000000))
  const [busy, setBusy] = useState('')

  useEffect(() => {
    if (settings) setLimit(Number(settings.weekly_limit))
  }, [settings])

  const run = async (key, fn, okMsg) => {
    setBusy(key)
    try {
      await fn()
      await reloadAll()
      if (okMsg) notify(okMsg)
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setBusy('')
    }
  }

  const saveLimit = () => {
    if (limit <= 0) return notify('Limit harus lebih dari 0', 'error')
    run('limit', () => api.updateWeeklyLimit(limit), 'Limit mingguan disimpan')
  }

  const resetCarry = () => {
    if (!window.confirm('Mulai ulang rollover dari Rp 0 pada minggu ini?')) return
    run('reset', api.resetRollover, 'Rollover direset')
  }

  const recalc = () => run('recalc', api.recalculateBalances, 'Saldo dihitung ulang dari seluruh transaksi')

  const exportAll = async (kind) => {
    setBusy(kind)
    try {
      const all = await api.fetchTransactions()
      if (!all.length) return notify('Belum ada transaksi', 'error')
      const stamp = new Date().toISOString().slice(0, 10)
      if (kind === 'csv') exportCSV(all, accountMap, `dompetku_semua_${stamp}.csv`)
      else await exportExcel(all, accountMap, `dompetku_semua_${stamp}.xlsx`)
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <Header title="Pengaturan" />
      <div className="page">
        <section className="card">
          <h3>Tampilan</h3>
          <div className="segmented segmented-3">
            {[
              ['light', '☀️ Terang'],
              ['dark', '🌙 Gelap'],
              ['system', '⚙️ Sistem'],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`seg${preference === k ? ' active' : ''}`}
                onClick={() => setPreference(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="card">
          <h3>Limit mingguan</h3>
          <p className="muted small">Periode Senin–Minggu. Sisa (plus/minus) otomatis dibawa ke minggu berikutnya.</p>
          <div className="field">
            <AmountInput id="weekly-limit" value={limit} onChange={setLimit} ariaLabel="Limit mingguan" />
          </div>
          <button type="button" className="btn btn-primary btn-block" disabled={busy === 'limit'} onClick={saveLimit}>
            {busy === 'limit' ? 'Menyimpan…' : 'Simpan limit'}
          </button>
          <p className="muted small">
            Limit baru berlaku mulai minggu ini; sisa minggu-minggu sebelumnya tetap dihitung dengan limit lama.
          </p>
          {budget && (
            <dl className="kv">
              <div>
                <dt>Rollover dihitung sejak</dt>
                <dd>{budget.tracking_start ? fmtDayLong(parseDateOnly(budget.tracking_start)) : '-'}</dd>
              </div>
              <div>
                <dt>Sisa minggu lalu</dt>
                <dd>
                  <Money value={budget.carry_over} sign />
                </dd>
              </div>
            </dl>
          )}
          <button type="button" className="btn btn-ghost btn-block" disabled={busy === 'reset'} onClick={resetCarry}>
            Reset rollover ke Rp 0
          </button>
        </section>

        <section className="card">
          <h3>Rekening</h3>
          <div className="acc-rows">
            {accounts.map((a) => (
              <AccountEditor key={a.id} account={a} onSaved={reloadAll} />
            ))}
          </div>
          <button type="button" className="btn btn-ghost btn-block" disabled={busy === 'recalc'} onClick={recalc}>
            <IconRefresh width={18} height={18} /> {busy === 'recalc' ? 'Menghitung…' : 'Hitung ulang saldo'}
          </button>
        </section>

        <section className="card">
          <h3>Ekspor semua data</h3>
          <div className="row-actions">
            <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => exportAll('csv')}>
              <IconDownload width={18} height={18} /> CSV
            </button>
            <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => exportAll('xlsx')}>
              <IconDownload width={18} height={18} /> Excel
            </button>
          </div>
        </section>

        <section className="card note-card">
          <h3>🔐 Catatan keamanan</h3>
          <p className="small">
            Aplikasi ini tanpa login. Siapa pun yang mengetahui alamat web ini dapat melihat dan mengubah data. Jangan
            bagikan URL, dan rutin ekspor data sebagai cadangan.
          </p>
        </section>

        <p className="footer-note">DompetKu · data tersimpan di Supabase</p>
      </div>
    </>
  )
}
