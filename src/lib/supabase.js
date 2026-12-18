import { createClient } from '@supabase/supabase-js'

// Bersihkan spasi/baris baru & akhiran "/rest/v1" atau "/" yang sering ikut tersalin.
const clean = (v) => String(v || '').trim().replace(/^["']|["']$/g, '')
const url = clean(import.meta.env.VITE_SUPABASE_URL).replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '')
const key = clean(import.meta.env.VITE_SUPABASE_ANON_KEY)

export const isConfigured = Boolean(url && key)
export const supabaseHost = (() => {
  try {
    return new URL(url).host
  } catch {
    return url || '(kosong)'
  }
})()
export const keyKind = key.startsWith('sb_publishable_')
  ? 'publishable'
  : key.startsWith('sb_secret_')
    ? 'SECRET (salah!)'
    : key.startsWith('eyJ')
      ? 'anon (JWT)'
      : 'tidak dikenal'

// Tanpa Auth: matikan sesi supaya supabase-js tidak menulis apa pun ke LocalStorage.
export const supabase = isConfigured
  ? createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
  : null
