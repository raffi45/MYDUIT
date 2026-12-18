import { useRef, useState } from 'react'
import Money from './Money'

/**
 * Kartu rekening horizontal (swipe).
 * Anti-bentrok dengan swipe-back Safari iOS:
 *  1. Scroll native (CSS scroll-snap), bukan gesture JS → Safari memprioritaskan scroll elemen.
 *  2. Area geser diberi jarak 24px dari tepi layar (zona edge-swipe Safari ±20px),
 *     sehingga sentuhan awal pada kartu tidak pernah berasal dari tepi layar.
 *  3. overscroll-behavior-x: contain → pantulan di ujung daftar tidak "bocor" ke navigasi.
 *  4. Aplikasi tidak pernah pushState, jadi tidak ada riwayat yang bisa ter-"back" secara tidak sengaja.
 */
export default function AccountCarousel({ accounts, onSelect }) {
  const ref = useRef(null)
  const [index, setIndex] = useState(0)

  const onScroll = () => {
    const el = ref.current
    const card = el?.firstElementChild
    if (!card) return
    const step = card.getBoundingClientRect().width + 12
    setIndex(Math.max(0, Math.min(accounts.length - 1, Math.round(el.scrollLeft / step))))
  }

  const goTo = (i) => {
    const el = ref.current
    const card = el?.children[i]
    if (card) el.scrollTo({ left: card.offsetLeft - 24, behavior: 'smooth' })
  }

  return (
    <section className="carousel-wrap" aria-label="Saldo per rekening">
      <div className="carousel" ref={ref} onScroll={onScroll}>
        {accounts.map((a) => (
          <button
            key={a.id}
            type="button"
            className="acc-card"
            style={{ '--acc': a.color }}
            onClick={() => onSelect?.(a)}
          >
            <div className="acc-top">
              <span className="acc-code">{a.code}</span>
              <span className="acc-chip" aria-hidden />
            </div>
            <div className="acc-name">{a.name}</div>
            <div className="acc-balance">
              <Money value={a.current_balance} />
            </div>
            <div className="acc-foot">Ketuk untuk lihat riwayat</div>
          </button>
        ))}
      </div>
      <div className="dots">
        {accounts.map((a, i) => (
          <button
            key={a.id}
            type="button"
            className={`dot${i === index ? ' active' : ''}`}
            aria-label={`Kartu ${a.name}`}
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </section>
  )
}
