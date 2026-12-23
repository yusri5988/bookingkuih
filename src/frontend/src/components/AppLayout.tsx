import { useEffect, useRef, useState, type ReactNode } from 'react'
import '../merchant.css'
import ketupat from '../assets/images/ketupat.svg'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ApiErrorException, api, getToken, clearToken, type UserResource } from '../lib/api'

interface AppLayoutSession {
  user: UserResource
  setUser: (user: UserResource) => void
  handleLogout: () => Promise<void>
}

interface AppLayoutProps {
  children: ReactNode | ((context: AppLayoutSession) => ReactNode)
}

function GridIcon({ className = '' }: { className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="7" height="7" x="3" y="3" rx="1.5" />
      <rect width="7" height="7" x="14" y="3" rx="1.5" />
      <rect width="7" height="7" x="14" y="14" rx="1.5" />
      <rect width="7" height="7" x="3" y="14" rx="1.5" />
    </svg>
  )
}

function SettingsIcon({ className = '' }: { className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

type MenuIconName = 'grid' | 'shop' | 'products' | 'orders' | 'payments' | 'subscription' | 'merchants' | 'plans' | 'settings'

function MenuIcon({ name }: { name: MenuIconName }) {
  if (name === 'grid') return <GridIcon />
  if (name === 'settings') return <SettingsIcon />

  const icons: Record<Exclude<MenuIconName, 'grid' | 'settings'>, ReactNode> = {
    shop: <><path d="M3 10V8l2-5h14l2 5v2a3 3 0 0 1-3 3 3 3 0 0 1-3-3 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" /><path d="M5 12v9h14v-9M9 21v-5h6v5" /></>,
    products: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v9M8 5.3l8 4.5" /></>,
    orders: <><path d="M6 4h12a2 2 0 0 1 2 2v15l-3-2-2.5 2L12 19l-2.5 2L7 19l-3 2V6a2 2 0 0 1 2-2Z" /><path d="M8 9h8M8 13h8" /></>,
    payments: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10h18M7 14h4M15 14h2" /></>,
    subscription: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 10h18M7 15h4M16 15h1" /></>,
    merchants: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M18 13a5 5 0 0 1 3 5v2" /></>,
    plans: <><path d="M4 4h11l5 5v11H4V4Z" /><path d="M15 4v5h5M8 12h8M8 16h8M8 8h3" /></>,
  }
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{icons[name]}</svg>
}

function SidebarToggleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="18" height="18" x="3" y="3" rx="3" />
      <path d="M9 3v18" />
    </svg>
  )
}

function sidebarLinks(role: PanelRole): { to: string; label: string; icon: MenuIconName }[] {
  if (role === 'admin') {
    return [
      { to: '/admin', label: 'Ringkasan Platform', icon: 'grid' },
      { to: '/admin/merchants', label: 'Peniaga', icon: 'merchants' },
      { to: '/admin/plans', label: 'Pakej Langganan', icon: 'plans' },
      { to: '/profile', label: 'Tetapan Akaun', icon: 'settings' },
    ]
  }
  return [
    { to: '/merchant', label: 'Ringkasan', icon: 'grid' },
    { to: '/merchant/orders', label: 'Tempahan', icon: 'orders' },
    { to: '/merchant/payments', label: 'Bayaran', icon: 'payments' },
    { to: '/merchant/products', label: 'Produk', icon: 'products' },
    { to: '/merchant/shop', label: 'Kedai saya', icon: 'shop' },
    { to: '/profile', label: 'Tetapan Akaun', icon: 'settings' },
  ]
}

type PanelRole = 'merchant' | 'admin'

const PANEL_CONFIG: Record<PanelRole, { home: string; workspace: string; menuLabel: string; groups: string[] }> = {
  merchant: { home: '/merchant', workspace: 'Admin Peniaga', menuLabel: 'Menu peniaga', groups: ['Operasi', 'Pengurusan'] },
  admin: { home: '/admin', workspace: 'Admin Global', menuLabel: 'Menu admin global', groups: ['Platform', 'Akaun'] },
}

const ROUTE_TITLES: Record<string, string> = {
  '/merchant': 'Ringkasan | BookingKuih',
  '/merchant/orders': 'Tempahan | BookingKuih',
  '/merchant/payments': 'Bayaran & Resit | BookingKuih',
  '/merchant/products': 'Produk | BookingKuih',
  '/merchant/shop': 'Kedai saya | BookingKuih',
  '/merchant/subscription': 'Langganan | BookingKuih',
  '/admin': 'Ringkasan Platform | Admin BookingKuih',
  '/admin/merchants': 'Peniaga | Admin BookingKuih',
  '/admin/plans': 'Pakej Langganan | Admin BookingKuih',
  '/profile': 'Tetapan Akaun | BookingKuih',
}

function pageTitle(pathname: string): string {
  return ROUTE_TITLES[pathname] ?? 'BookingKuih | Tempahan Kuih Raya'
}

function PanelLayout({ user, handleLogout, children }: Pick<AppLayoutSession, 'user' | 'handleLogout'> & { children: ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const [compact, setCompact] = useState(false)
  const role: PanelRole = user.role === 'admin' ? 'admin' : 'merchant'
  const config = PANEL_CONFIG[role]
  const links = sidebarLinks(role)
  // Merchant groups are Operasi (first four) + Pengurusan (the rest); Admin Global
  // groups are Platform (first three) + Akaun (Tetapan Akaun).
  const groupLinks = role === 'merchant'
    ? [links.slice(0, 4), links.slice(4)]
    : [links.slice(0, 3), links.slice(3)]

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)')
    const closeDrawer = () => drawer.current?.close()
    desktop.addEventListener('change', closeDrawer)
    return () => desktop.removeEventListener('change', closeDrawer)
  }, [])

  const navigation = (
    <nav className="mk-nav" aria-label={config.menuLabel}>
      {config.groups.map((label, index) => (
        <div key={label}>
          <div className="mk-nav-label">{label}</div>
          {(groupLinks[index] ?? []).map(link => (
            <NavLink key={link.to} to={link.to} end title={link.label} aria-label={link.label}
              onClick={() => drawer.current?.close()}>
              <MenuIcon name={link.icon} />
              <span>{link.label}</span>
            </NavLink>
          ))}
        </div>
      ))}
      <button className="mk-logout" onClick={handleLogout} title="Log keluar" aria-label="Log keluar">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5" />
        </svg>
        <span>Log keluar</span>
      </button>
    </nav>
  )

  return (
    <div className={`merchant mk-shell${role === 'admin' ? ' admin-global' : ''}${compact ? ' mk-compact' : ''}`} lang="ms">
      <aside className="mk-sidebar">
        <Link to={config.home} className="mk-brand" aria-label="BookingKuih">
          <img src={ketupat} alt="" width="34" height="38" /><span>BookingKuih</span>
        </Link>
        {navigation}
      </aside>
      <dialog ref={drawer} className="mk-drawer" aria-label={config.menuLabel}
        onClick={event => { if (event.target === event.currentTarget) drawer.current?.close() }}>
        <div className="mk-row">
          <span className="mk-brand"><img src={ketupat} alt="" width="32" />BookingKuih</span>
          <button className="mk-toggle" onClick={() => drawer.current?.close()} aria-label="Tutup menu">×</button>
        </div>
        {navigation}
      </dialog>
      <div className="mk-workspace">
        <header className="mk-bar">
          <button className="mk-toggle mk-desktop" aria-label="Menu sisi" aria-expanded={!compact}
            onClick={() => setCompact(!compact)}><SidebarToggleIcon /></button>
          <button className="mk-toggle mk-mobile" aria-label="Buka menu" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M3 5h18M3 12h18M3 19h18" />
            </svg>
          </button>
          <span className="mk-desktop">{config.workspace}</span>
          <Link className="mk-mobile mk-brand" to={config.home}>BookingKuih</Link>
        </header>
        <main className="mk-main">{children}</main>
      </div>
    </div>
  )
}

export function AppLayout({ children }: AppLayoutProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState<UserResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!getToken()) {
      navigate('/login', { replace: true })
      return
    }

    let cancelled = false
    setLoading(true)
    setLoadError('')

    api
      .me()
      .then((me) => {
        if (!cancelled) setUser(me)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiErrorException && (err.status === 401 || err.status === 403)) {
          clearToken()
          navigate('/login', { replace: true })
          return
        }
        setLoadError('Gagal menyambung ke pelayan. Sila cuba lagi.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [navigate, reloadKey])

  async function handleLogout() {
    try {
      await api.logout()
    } catch {
      // Local session is cleared either way
    }
    clearToken()
    navigate('/login', { replace: true })
  }

  const pageHead = (
    <>
      <title>{pageTitle(location.pathname)}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />
    </>
  )

  if (loading) {
    return (
      <div className="cf-loading-state">
        {pageHead}
        <div className="cf-spinner" />
        <p style={{ color: '#86868b', fontSize: '13px', fontWeight: 500 }}>Memuatkan…</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="cf-loading-state">
        {pageHead}
        <p style={{ color: '#86868b', fontSize: '14px', fontWeight: 500 }}>{loadError}</p>
        <button
          type="button"
          className="apple-btn-primary"
          style={{ width: 'auto', marginTop: 12 }}
          onClick={() => setReloadKey((k) => k + 1)}
        >
          Cuba lagi
        </button>
      </div>
    )
  }

  if (!user) return null

  const sessionValue: AppLayoutSession = { user, setUser, handleLogout }

  return (
    <>
      {pageHead}
      <PanelLayout user={user} handleLogout={handleLogout}>
        {typeof children === 'function' ? children(sessionValue) : children}
      </PanelLayout>
    </>
  )
}
