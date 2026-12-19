import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import village from '../../assets/images/malam-syawal.svg'
import { AppLayout } from '../../components/AppLayout'
import { api, formatRM, type AdminDashboardResource } from '../../lib/api'
import { ErrorBox, LoadingState, PageHeader, RoleGuard, errorText } from '../merchant/shared'

function AdminContent() {
  const [data, setData] = useState<AdminDashboardResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .adminDashboard()
      .then(setData)
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [])

  const activePercent = data?.shopCount
    ? Math.round(data.activeShopCount / data.shopCount * 100)
    : null

  return (
    <div>
      <PageHeader title="Ringkasan Platform" subtitle="Statistik keseluruhan SaaS BookingKuih."
        actions={(
          <>
            <Link to="/admin/plans" className="apple-btn-secondary">Pakej langganan</Link>
            <Link to="/admin/merchants" className="apple-btn-primary">Urus peniaga</Link>
          </>
        )} />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <LoadingState />
      ) : data ? (
        <div className="mk-overview">
          <section className="mk-sales">
            <img src={village} alt="" />
            <div>
              <h2>Nilai transaksi platform</h2>
              <strong>{formatRM(data.totalSalesSen)}</strong>
              <p>{data.orderCount} tempahan</p>
            </div>
          </section>
          <section className="bk-card mk-collection">
            <h2>Kedai aktif</h2>
            <div className="mk-collection-body">
              <div className="mk-ring">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="44" stroke={activePercent === null ? '#e5ebe5' : '#eeb956'} />
                  <circle cx="50" cy="50" r="44" stroke="var(--green)" pathLength="100"
                    strokeDasharray={`${activePercent ?? 0} 100`} />
                </svg>
                {activePercent === null ? '—' : `${activePercent}%`}
              </div>
              <dl>
                <dt>Kedai aktif</dt><dd>{data.activeShopCount}</dd>
                <dt>Belum aktif</dt><dd>{data.shopCount - data.activeShopCount}</dd>
              </dl>
            </div>
          </section>
          <section className="bk-card adm-summary">
            <h2>Gambaran platform</h2>
            <dl className="adm-summary-list">
              <div><dt>Jumlah peniaga (kedai)</dt><dd>{data.shopCount}</dd></div>
              <div><dt>Kedai aktif</dt><dd>{data.activeShopCount}</dd></div>
              <div><dt>Jumlah order platform</dt><dd>{data.orderCount}</dd></div>
              <div><dt>Nilai transaksi platform</dt><dd>{formatRM(data.totalSalesSen)}</dd></div>
            </dl>
            <p className="adm-note">
              Nilai transaksi ialah jumlah jualan semua peniaga (duit customer masuk terus ke akaun peniaga; platform tidak memegang duit jualan).
            </p>
          </section>
          <section className="bk-card mk-shortcuts">
            <h2>Pintasan</h2>
            <Link to="/admin/merchants">Urus peniaga dan langganan mereka</Link>
            <Link to="/admin/plans">Urus pakej langganan SaaS</Link>
            <Link to="/profile">Tetapan akaun admin</Link>
          </section>
        </div>
      ) : null}
    </div>
  )
}

export default function AdminDashboard() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="admin">
          <AdminContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
