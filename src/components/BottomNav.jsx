import { IconChart, IconGear, IconHome, IconList, IconPlus } from './Icons'

const ITEMS = [
  { key: 'home', label: 'Beranda', Icon: IconHome },
  { key: 'history', label: 'Riwayat', Icon: IconList },
  { key: 'add', label: 'Tambah', Icon: IconPlus },
  { key: 'stats', label: 'Statistik', Icon: IconChart },
  { key: 'settings', label: 'Pengaturan', Icon: IconGear },
]

export default function BottomNav({ tab, onChange, onAdd }) {
  return (
    <nav className="bottom-nav" aria-label="Navigasi utama">
      {ITEMS.map(({ key, label, Icon }) =>
        key === 'add' ? (
          <button key={key} type="button" className="nav-add" onClick={onAdd} aria-label="Tambah transaksi">
            <span className="nav-add-circle">
              <Icon width={26} height={26} strokeWidth={2.6} />
            </span>
            <span className="nav-label">{label}</span>
          </button>
        ) : (
          <button
            key={key}
            type="button"
            className={`nav-item${tab === key ? ' active' : ''}`}
            onClick={() => onChange(key)}
            aria-current={tab === key ? 'page' : undefined}
          >
            <Icon />
            <span className="nav-label">{label}</span>
          </button>
        ),
      )}
    </nav>
  )
}
