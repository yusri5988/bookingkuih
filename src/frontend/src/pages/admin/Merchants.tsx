import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import {
  api,
  formatDate,
  formatRM,
  type AdminMerchantResource,
  type MerchantSubscriptionResource,
  type SubscriptionPlanResource,
} from '../../lib/api'
import {
  EmptyState,
  ErrorBox,
  LoadingState,
  PageHeader,
  RoleGuard,
  SuccessBox,
  errorText,
} from '../merchant/shared'

type StatusFilter = 'all' | 'active' | 'suspended'

const SUB_STATUS_LABELS: Record<MerchantSubscriptionResource['status'], string> = {
  trial: 'Percubaan',
  active: 'Aktif',
  expired: 'Tamat tempoh',
  suspended: 'Digantung',
  cancelled: 'Dibatalkan',
}

const SUB_STATUS_BADGE: Record<MerchantSubscriptionResource['status'], string> = {
  trial: 'apple-badge-blue',
  active: 'apple-badge-green',
  expired: 'bk-badge-orange',
  suspended: 'bk-badge-red',
  cancelled: 'bk-badge-gray',
}

function ExternalIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

function MerchantsContent() {
  const [merchants, setMerchants] = useState<AdminMerchantResource[]>([])
  const [plans, setPlans] = useState<SubscriptionPlanResource[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [planChoice, setPlanChoice] = useState<Record<number, string>>({})
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [newMerchant, setNewMerchant] = useState({ name: '', email: '', password: '' })
  const [creating, setCreating] = useState(false)

  const perPage = 20
  const totalPages = Math.max(1, Math.ceil(total / perPage))

  const load = useCallback(async () => {
    const [result, planList] = await Promise.all([api.adminMerchants(page, perPage), api.listAllPlans()])
    setMerchants(result.data)
    setTotal(result.meta.total)
    setPlans(planList)
  }, [page])

  useEffect(() => {
    setLoading(true)
    load()
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [load])

  async function run(shopId: number, action: () => Promise<unknown>, message: string, clearChoice = false) {
    setBusyId(shopId)
    setError('')
    setSuccess('')
    try {
      await action()
      if (clearChoice) {
        setPlanChoice((prev) => {
          const next = { ...prev }
          delete next[shopId]
          return next
        })
      }
      setSuccess(message)
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusyId(null)
    }
  }

  async function createMerchant(event: FormEvent) {
    event.preventDefault()
    setCreating(true)
    setError('')
    setSuccess('')
    try {
      await api.register(newMerchant)
      setNewMerchant({ name: '', email: '', password: '' })
      setShowPassword(false)
      setShowForm(false)
      setSuccess('Akaun peniaga dicipta. Peniaga boleh log masuk dan melengkapkan kedainya.')
      if (page !== 1) setPage(1)
      else await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setCreating(false)
    }
  }

  const query = search.trim().toLowerCase()
  const filteredMerchants = merchants.filter((merchant) => {
    if (filter === 'active' && !merchant.isActive) return false
    if (filter === 'suspended' && merchant.isActive) return false
    if (!query) return true
    return `${merchant.shopName} ${merchant.slug} ${merchant.ownerName} ${merchant.ownerEmail}`
      .toLowerCase()
      .includes(query)
  })

  const showExactCounts = total <= merchants.length
  const activeCount = merchants.filter((m) => m.isActive).length
  const suspendedCount = merchants.length - activeCount

  return (
    <div className="adm-merchants-page">
      <PageHeader
        title="Peniaga"
        subtitle="Urus akaun peniaga, status kedai dan langganan SaaS mereka."
        actions={(
          <button
            type="button"
            className="apple-btn-primary"
            aria-expanded={showForm}
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? 'Tutup borang' : '+ Cipta peniaga'}
          </button>
        )}
      />

      {error ? <ErrorBox message={error} /> : null}
      {success ? <SuccessBox message={success} /> : null}

      {showForm ? (
        <form onSubmit={createMerchant} className="bk-card adm-create-card">
          <div className="adm-create-head">
            <div className="adm-create-head-main">
              <span className="mk-shop-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M19 8v6M16 11h6" />
                </svg>
              </span>
              <div>
                <h2>Cipta akaun peniaga baharu</h2>
                <p>Peniaga boleh terus log masuk dan melengkapkan maklumat kedai selepas akaun dicipta.</p>
              </div>
            </div>
            <button
              type="button"
              className="adm-create-close"
              onClick={() => setShowForm(false)}
              aria-label="Tutup borang"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="adm-create-grid">
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="am-name">Nama peniaga</label>
              <input
                autoFocus
                id="am-name"
                className="apple-input"
                placeholder="Contoh: Siti Aminah"
                value={newMerchant.name}
                onChange={(e) => setNewMerchant({ ...newMerchant, name: e.target.value })}
                required
              />
            </div>
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="am-email">E-mel</label>
              <input
                id="am-email"
                type="email"
                className="apple-input"
                placeholder="siti@contoh.com"
                value={newMerchant.email}
                onChange={(e) => setNewMerchant({ ...newMerchant, email: e.target.value })}
                required
              />
            </div>
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="am-password">Kata laluan sementara</label>
              <div className="adm-password-wrap">
                <input
                  id="am-password"
                  type={showPassword ? 'text' : 'password'}
                  className="apple-input"
                  placeholder="Minimum 8 aksara"
                  value={newMerchant.password}
                  onChange={(e) => setNewMerchant({ ...newMerchant, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  className="adm-password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata laluan' : 'Tunjukkan kata laluan'}
                >
                  {showPassword ? 'Sembunyi' : 'Lihat'}
                </button>
              </div>
            </div>
          </div>

          <div className="adm-create-foot">
            <button type="button" className="apple-btn-secondary adm-create-btn" onClick={() => setShowForm(false)}>
              Batal
            </button>
            <button type="submit" className="apple-btn-primary adm-create-btn" disabled={creating}>
              {creating ? 'Mencipta…' : 'Cipta peniaga'}
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <LoadingState />
      ) : merchants.length === 0 ? (
        <EmptyState text="Belum ada peniaga berdaftar." />
      ) : (
        <section className="adm-merchants-section" aria-label="Senarai peniaga">
          <div className="adm-toolbar">
            <div className="adm-toolbar-title">
              <h2>Senarai peniaga</h2>
              <span className="adm-count-pill">{total} berdaftar</span>
              {totalPages > 1 ? <span className="adm-page-meta">Halaman {page} / {totalPages}</span> : null}
            </div>

            <div className="adm-toolbar-controls">
              <div className="mk-tabs" role="tablist" aria-label="Tapis status kedai">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'all'}
                  className={`mk-tab${filter === 'all' ? ' is-active' : ''}`}
                  onClick={() => setFilter('all')}
                >
                  Semua{showExactCounts ? <span>{merchants.length}</span> : null}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'active'}
                  className={`mk-tab${filter === 'active' ? ' is-active' : ''}`}
                  onClick={() => setFilter('active')}
                >
                  Aktif{showExactCounts ? <span>{activeCount}</span> : null}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'suspended'}
                  className={`mk-tab${filter === 'suspended' ? ' is-active' : ''}`}
                  onClick={() => setFilter('suspended')}
                >
                  Digantung{showExactCounts ? <span>{suspendedCount}</span> : null}
                </button>
              </div>

              <div className="adm-search">
                <SearchIcon />
                <input
                  type="search"
                  aria-label="Cari kedai, peniaga atau e-mel"
                  placeholder="Cari kedai, peniaga atau e-mel…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search ? (
                  <button
                    type="button"
                    className="adm-search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Kosongkan carian"
                  >
                    <CloseIcon />
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {filteredMerchants.length === 0 ? (
            <div className="bk-card bk-empty adm-filtered-empty">
              <p>Tiada peniaga sepadan dengan penapis pada halaman ini.</p>
              <button
                type="button"
                className="apple-btn-secondary adm-m-btn"
                onClick={() => {
                  setFilter('all')
                  setSearch('')
                }}
              >
                Set semula penapis
              </button>
            </div>
          ) : (
            <div className="adm-merchant-list">
              {filteredMerchants.map((merchant) => {
                const busy = busyId === merchant.shopId
                const sub = merchant.subscription
                const initial = merchant.shopName.trim().charAt(0).toUpperCase() || 'K'

                return (
                  <article
                    key={merchant.shopId}
                    className={`adm-m-card${merchant.isActive ? '' : ' is-suspended'}`}
                  >
                    <header className="adm-m-head">
                      <div className="adm-m-identity">
                        <span className="adm-m-avatar" aria-hidden="true">{initial}</span>
                        <div className="adm-m-info">
                          <div className="adm-m-title-row">
                            <h3>{merchant.shopName}</h3>
                            <Link
                              className="adm-m-slug"
                              to={`/s/${merchant.slug}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <span>/s/{merchant.slug}</span>
                              <ExternalIcon />
                            </Link>
                          </div>
                          <p className="adm-m-owner">
                            <span>{merchant.ownerName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{merchant.ownerEmail}</span>
                          </p>
                        </div>
                      </div>

                      <div className="adm-m-badges">
                        <span className={`apple-badge adm-pill ${merchant.isActive ? 'apple-badge-green' : 'bk-badge-red'}`}>
                          <span className="adm-pill-dot" aria-hidden="true" />
                          {merchant.isActive ? 'Kedai aktif' : 'Kedai digantung'}
                        </span>
                        <span className={`apple-badge adm-pill ${merchant.isOrderOpen ? 'apple-badge-blue' : 'bk-badge-gray'}`}>
                          {merchant.isOrderOpen ? 'Tempahan dibuka' : 'Tempahan ditutup'}
                        </span>
                      </div>
                    </header>

                    <div className="adm-m-body">
                      <div className="adm-m-sub">
                        <span className="adm-m-label">Langganan SaaS</span>
                        {sub ? (
                          <>
                            <div className="adm-m-sub-row">
                              <strong className="adm-m-plan">
                                {sub.planName ?? (sub.license ? 'Lesen TheBrainlogic' : 'Percubaan')}
                              </strong>
                              <span className={`apple-badge adm-pill ${SUB_STATUS_BADGE[sub.status]}`}>
                                {SUB_STATUS_LABELS[sub.status]}
                              </span>
                              {sub.license ? (
                                <span className={`apple-badge adm-pill ${sub.license.kind === 'paid' ? 'apple-badge-green' : 'bk-badge-orange'}`}>
                                  {sub.license.kind === 'paid'
                                    ? `Berbayar · ${formatRM(sub.license.orderAmountMinor)}`
                                    : 'Percuma (RM0)'}
                                </span>
                              ) : null}
                            </div>
                            <p className="adm-m-dates">
                              Mula {formatDate(sub.startsAt)} · {sub.endsAt ? `Tamat ${formatDate(sub.endsAt)}` : 'Tiada had tempoh'}
                            </p>
                            {sub.license ? (
                              <p className="adm-m-dates">
                                Kaedah: {sub.license.orderPaymentMethod}
                                {sub.license.orderNumber ? ` · Pesanan ${sub.license.orderNumber}` : ''}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <p className="adm-m-empty-sub">Tiada langganan aktif</p>
                        )}
                      </div>

                      <div className="adm-m-controls">
                        <div className="adm-m-assign">
                          <div className="adm-select-wrap">
                            <select
                              className="apple-input adm-m-select"
                              aria-label={`Pilih pakej untuk ${merchant.shopName}`}
                              disabled={busy}
                              value={planChoice[merchant.shopId] ?? ''}
                              onChange={(e) => setPlanChoice({ ...planChoice, [merchant.shopId]: e.target.value })}
                            >
                              <option value="">Pilih pakej…</option>
                              {plans.map((plan) => (
                                <option key={plan.id} value={plan.id}>{plan.name}</option>
                              ))}
                            </select>
                            <ChevronDownIcon />
                          </div>
                          <button
                            type="button"
                            className="apple-btn-primary adm-m-btn"
                            disabled={busy || !planChoice[merchant.shopId]}
                            onClick={() =>
                              void run(
                                merchant.shopId,
                                () => api.assignPlan(merchant.shopId, Number(planChoice[merchant.shopId])),
                                'Pakej diberikan kepada peniaga.',
                                true,
                              )
                            }
                          >
                            Berikan pakej
                          </button>
                        </div>

                        <div className="adm-m-actions">
                          <button
                            type="button"
                            className="apple-btn-secondary adm-m-btn"
                            disabled={busy}
                            onClick={() =>
                              void run(
                                merchant.shopId,
                                () => api.extendSubscription(merchant.shopId, 30),
                                'Langganan dilanjutkan 30 hari.',
                              )
                            }
                          >
                            Lanjut 30 hari
                          </button>
                          {sub?.status === 'suspended' ? (
                            <button
                              type="button"
                              className="apple-btn-secondary is-positive adm-m-btn"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  merchant.shopId,
                                  () => api.setSubscriptionStatus(merchant.shopId, 'active'),
                                  'Langganan diaktifkan semula.',
                                )
                              }
                            >
                              Aktifkan langganan
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="apple-btn-danger adm-m-btn"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  merchant.shopId,
                                  () => api.setSubscriptionStatus(merchant.shopId, 'suspended'),
                                  'Langganan digantung.',
                                )
                              }
                            >
                              Gantung langganan
                            </button>
                          )}
                          <button
                            type="button"
                            className={`${merchant.isActive ? 'apple-btn-danger' : 'apple-btn-secondary is-positive'} adm-m-btn adm-m-shop-toggle`}
                            disabled={busy}
                            onClick={() =>
                              void run(
                                merchant.shopId,
                                () => api.setShopActive(merchant.shopId, !merchant.isActive),
                                merchant.isActive ? 'Kedai digantung.' : 'Kedai diaktifkan semula.',
                              )
                            }
                          >
                            {merchant.isActive ? 'Suspend kedai' : 'Aktifkan kedai'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {total > perPage ? (
            <div className="adm-pagination">
              <button
                type="button"
                className="apple-btn-secondary adm-m-btn"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </button>
              <span className="adm-pagination-meta">
                Halaman {page} daripada {totalPages} · {total} peniaga
              </span>
              <button
                type="button"
                className="apple-btn-secondary adm-m-btn"
                disabled={page * perPage >= total}
                onClick={() => setPage((p) => p + 1)}
              >
                Seterusnya
              </button>
            </div>
          ) : null}
        </section>
      )}
    </div>
  )
}

export default function AdminMerchants() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="admin">
          <MerchantsContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
