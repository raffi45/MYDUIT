export default function Header({ title, subtitle, right }) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="app-header-text">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {right && <div className="header-actions">{right}</div>}
      </div>
    </header>
  )
}
