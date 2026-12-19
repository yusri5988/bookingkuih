import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import village from '../../assets/images/malam-syawal.svg'
import { AppLayout } from '../../components/AppLayout'
import {
  api,
  formatRM,
  type MerchantDashboardResource,
} from '../../lib/api'
import { ErrorBox, LoadingState, PageHeader, RoleGuard, errorText } from './shared'

function DashboardContent() {
  const [data, setData] = useState<MerchantDashboardResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    api
      .merchantDashboard()
      .then(setData)
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [])

  const paidPercent = data?.totalSalesSen
    ? Math.round(data.amountPaidSen / data.totalSalesSen * 100)
    : null

  return (
    <div>
      <PageHeader title="Ringkasan" subtitle="Jualan dan tempahan kedai anda."
        actions={<Link to="/merchant/orders" className="apple-btn-primary">Urus tempahan</Link>} />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <LoadingState />
      ) : data ? (
        <div className="mk-overview">
          <section className="mk-sales">
            <img src={village} alt="" />
            <div>
              <h2>Jumlah jualan</h2>
              <strong>{formatRM(data.totalSalesSen)}</strong>
              <p>{data.orderCount} tempahan</p>
            </div>
          </section>
          <section className="bk-card mk-collection">
            <h2>Kutipan bayaran</h2>
            <div className="mk-collection-body">
              <div className="mk-ring">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="44" stroke={paidPercent === null ? '#e5ebe5' : '#eeb956'} />
                  <circle cx="50" cy="50" r="44" stroke="var(--green)" pathLength="100"
                    strokeDasharray={`${paidPercent ?? 0} 100`} />
                </svg>
                {paidPercent === null ? '—' : `${paidPercent}%`}
              </div>
              <dl>
                <dt>Sudah dibayar</dt><dd>{formatRM(data.amountPaidSen)}</dd>
                <dt>Belum dibayar</dt><dd>{formatRM(data.outstandingSen)}</dd>
              </dl>
            </div>
          </section>
          <section className="bk-card mk-ranking">
            <div className="mk-row">
              <h2>Produk paling laris</h2>
              <Link to="/merchant/products">Urus produk</Link>
            </div>
            {data.topProducts.length ? (
              <ol>
                {data.topProducts.map((row, index) => (
                  <li key={row.productName}>
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <strong>{row.productName}</strong>
                    <span>{row.orderedJars} balang</span>
                    <progress aria-hidden="true" max={data.topProducts[0]?.orderedJars || 1} value={row.orderedJars} />
                  </li>
                ))}
              </ol>
            ) : (
              <div className="mk-no-sales">
                <strong>Belum ada jualan</strong>
                <p>Produk terlaris akan dipaparkan selepas tempahan pertama.</p>
                <Link to="/merchant/shop">Dapatkan pautan kedai</Link>
              </div>
            )}
          </section>
          <section className="bk-card mk-shortcuts">
            <h2>Pintasan</h2>
            <Link to="/merchant/orders">Urus tempahan pelanggan</Link>
            <Link to="/merchant/shop">Urus kedai dan pembayaran</Link>
            <Link to="/merchant/subscription">Lihat langganan</Link>
          </section>
        </div>
      ) : null}
    </div>
  )
}

export default function MerchantDashboard() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="merchant">
          <DashboardContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
