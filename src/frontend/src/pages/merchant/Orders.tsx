import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AppLayout } from '../../components/AppLayout'
import {
  FULFILLMENT_LABELS,
  ORDER_PAYMENT_KIND_LABELS,
  ORDER_PAYMENT_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  SALE_TYPE_LABELS,
  api,
  formatDateTime,
  formatRM,
  rmInputValue,
  senFromRMInput,
  whatsappDigits,
  type OrderPaymentStatus,
  type OrderResource,
  type OrderStatus,
  type OrderSummaryResource,
  type PaymentStatus,
} from '../../lib/api'
import {
  EmptyState,
  ErrorBox,
  LoadingState,
  OrderBadge,
  PageHeader,
  PaymentBadge,
  RoleGuard,
  SuccessBox,
  errorText,
} from './shared'

type OrdersTab = 'customers' | 'products'
type DetailIconName = 'user' | 'delivery' | 'bag' | 'sliders'

const PAYMENT_RECEIPT_BADGE: Record<OrderPaymentStatus, string> = {
  pending_review: 'bk-badge-purple',
  approved: 'apple-badge-green',
  rejected: 'bk-badge-red',
}

function DetailIcon({ name }: { name: DetailIconName }) {
  const icons: Record<DetailIconName, ReactNode> = {
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
    delivery: <><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" /><circle cx="7.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></>,
    bag: <><path d="M6 7h12l1 13H5L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></>,
    sliders: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="11" cy="18" r="2" fill="currentColor" /></>,
  }
  return (
    <span className="mk-detail-icon" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {icons[name]}
      </svg>
    </span>
  )
}

function DetailField({
  label,
  value,
  multiline = false,
  muted = false,
}: {
  label: string
  value: ReactNode
  multiline?: boolean
  muted?: boolean
}) {
  return (
    <div className={`mk-detail-field${multiline ? ' is-full' : ''}`}>
      <span className="apple-label">{label}</span>
      <div className={`mk-detail-box${multiline ? ' is-multiline' : ''}${muted ? ' is-muted' : ''}`}>
        {value}
      </div>
    </div>
  )
}

function customerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
}

function OrdersContent() {
  const [activeTab, setActiveTab] = useState<OrdersTab>('customers')
  const [customerDrilldown, setCustomerDrilldown] = useState<string | null>(null)
  const [orders, setOrders] = useState<OrderResource[]>([])
  const [summary, setSummary] = useState<OrderSummaryResource | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [search, setSearch] = useState('')

  const detail = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<OrderResource | null>(null)
  const [draftPaymentStatus, setDraftPaymentStatus] = useState<PaymentStatus>('unpaid')
  const [draftOrderStatus, setDraftOrderStatus] = useState<OrderStatus>('received')
  const [draftPaidRm, setDraftPaidRm] = useState('')
  const [savingDetail, setSavingDetail] = useState(false)
  const [reviewingPaymentId, setReviewingPaymentId] = useState<number | null>(null)
  const [rejectingPaymentId, setRejectingPaymentId] = useState<number | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')

  const load = useCallback(async () => {
    const sharedFilters = {
      search: search || undefined,
    }
    const [listResult, summaryResult] = await Promise.all([
      api.listOrders({ page, perPage: 20, ...sharedFilters }),
      api.orderSummary(sharedFilters),
    ])
    setOrders(listResult.data)
    setTotal(listResult.meta.total)
    setSummary(summaryResult)
  }, [page, search])

  useEffect(() => {
    setLoading(true)
    load()
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [load])

  useEffect(() => {
    if (selected) {
      if (!detail.current?.open) detail.current?.showModal()
      setDraftPaymentStatus(selected.paymentStatus)
      setDraftOrderStatus(selected.orderStatus)
      setDraftPaidRm(rmInputValue(selected.amountPaidSen))
      setRejectingPaymentId(null)
      setRejectionReason('')
    }
  }, [selected])

  async function openDetail(order: OrderResource) {
    setError('')
    setSuccess('')
    try {
      const fresh = await api.getOrder(order.id)
      setSelected(fresh)
    } catch (err) {
      setError(errorText(err))
    }
  }

  async function saveDetail() {
    if (!selected) return
    setSavingDetail(true)
    setError('')
    setSuccess('')
    try {
      const hasPaymentLedger = selected.payments.length > 0
      const updated = await api.updateOrder(selected.id, {
        orderStatus: draftOrderStatus,
        ...(hasPaymentLedger
          ? {}
          : {
              paymentStatus: draftPaymentStatus,
              amountPaidSen: senFromRMInput(draftPaidRm) ?? 0,
            }),
      })
      setSelected(current => current?.id === updated.id ? updated : current)
      setSuccess(`Tempahan ${updated.orderNumber} dikemas kini.`)
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSavingDetail(false)
    }
  }

  async function reviewPayment(paymentId: number, status: 'approved' | 'rejected') {
    if (!selected) return
    setError('')
    setSuccess('')

    if (status === 'rejected' && rejectingPaymentId !== paymentId) {
      setRejectingPaymentId(paymentId)
      setRejectionReason('')
      return
    }
    if (status === 'rejected' && !rejectionReason.trim()) {
      setError('Sila nyatakan sebab resit ditolak.')
      return
    }

    setReviewingPaymentId(paymentId)
    try {
      const updated = await api.reviewOrderPayment(selected.id, paymentId, {
        status,
        rejectionReason: status === 'rejected' ? rejectionReason.trim() : null,
      })
      setSelected((current) => current?.id === updated.id ? updated : current)
      setRejectingPaymentId(null)
      setRejectionReason('')
      setSuccess(
        status === 'approved'
          ? `Resit bayaran untuk ${updated.orderNumber} diluluskan.`
          : `Resit bayaran untuk ${updated.orderNumber} ditolak.`,
      )
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setReviewingPaymentId(null)
    }
  }

  function clearSearch() {
    setCustomerDrilldown(null)
    setSearch('')
    setPage(1)
  }

  function switchTab(nextTab: OrdersTab) {
    setActiveTab(nextTab)
    if (customerDrilldown) clearSearch()
  }

  const hasFilters = Boolean(search)
  const maxProductJars = summary?.byProduct[0]?.totalJars || 1
  const productSalesTotalSen = summary?.byProduct.reduce((sum, row) => sum + row.totalSalesSen, 0) ?? 0
  const showingCustomerOrders = activeTab === 'customers' && customerDrilldown !== null
  const detailTotalJars = selected ? selected.items.reduce((sum, item) => sum + item.quantity, 0) : 0
  const detailBalanceSen = selected ? Math.max(0, selected.totalSen - selected.amountPaidSen) : 0
  const detailLatestReceiptUrl = selected
    ? (selected.payments.length > 0
        ? selected.payments[selected.payments.length - 1]?.proofUrl ?? null
        : selected.paymentProofUrl)
    : null
  const draftPaidSen = senFromRMInput(draftPaidRm) ?? 0
  const draftBalanceSen = selected ? Math.max(0, selected.totalSen - draftPaidSen) : 0

  return (
    <div>
      <PageHeader title="Tempahan" subtitle="Ringkasan tempahan mengikut pelanggan dan produk kuih." />
      {!selected && error ? <ErrorBox message={error} /> : null}
      {!selected && success ? <SuccessBox message={success} /> : null}

      <div className="mk-filters">
        <input
          className="apple-input"
          type="search" aria-label="Cari tempahan" placeholder="Nama, telefon atau no. tempahan"
          value={search}
          onChange={(e) => {
            setCustomerDrilldown(null)
            setSearch(e.target.value)
            setPage(1)
          }}
        />
      </div>

      <div className="mk-orders-toolbar">
        <div className="mk-tabs" role="tablist" aria-label="Paparan tempahan">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'customers'}
            className={`mk-tab${activeTab === 'customers' ? ' is-active' : ''}`}
            onClick={() => switchTab('customers')}
          >
            Pelanggan <span>{summary?.byCustomer.length ?? 0}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'products'}
            className={`mk-tab${activeTab === 'products' ? ' is-active' : ''}`}
            onClick={() => switchTab('products')}
          >
            Produk <span>{summary?.byProduct.length ?? 0}</span>
          </button>
        </div>
        {hasFilters ? (
          <button
            type="button"
            className="apple-btn-secondary bk-btn-small"
            onClick={clearSearch}
          >
            Set semula carian
          </button>
        ) : null}
      </div>

      {loading ? (
        <LoadingState />
      ) : showingCustomerOrders ? (
        <section className="bk-card mk-orders" role="tabpanel">
          <div className="mk-row">
            <div>
              <h2>Tempahan {customerDrilldown} ({total})</h2>
              {total > 20 && <small>Halaman {page} daripada {Math.ceil(total / 20)}</small>}
            </div>
            <button type="button" className="apple-btn-secondary bk-btn-small" onClick={clearSearch}>
              ← Kembali ke Pelanggan
            </button>
          </div>
          {orders.length === 0 ? (
            <p className="mk-summary-note" style={{ marginTop: 12 }}>Tiada tempahan ditemui untuk pelanggan ini.</p>
          ) : (
            orders.map(order => (
              <article key={order.id}>
                <div>
                  <h3>{order.orderNumber}</h3>
                  <small>{formatDateTime(order.createdAt)}{order.source === 'manual' && ' · Manual'}</small>
                </div>
                <div>
                  <strong>{order.customerName}</strong>
                  <small>{order.customerPhone}</small>
                </div>
                <div className="mk-order-sum">
                  <strong>{formatRM(order.totalSen)}</strong>
                  <small>Baki {formatRM(order.totalSen - order.amountPaidSen)}</small>
                </div>
                <div className="bk-actions mk-status">
                  <PaymentBadge status={order.paymentStatus} />
                  <OrderBadge status={order.orderStatus} />
                </div>
                <p>{order.items.map(item => `${item.productName} × ${item.quantity}`).join(', ')}</p>
                <div className="bk-actions mk-order-actions">
                  <a className="mk-btn-whatsapp bk-btn-small"
                    href={`https://wa.me/${whatsappDigits(order.customerPhone)}?text=${encodeURIComponent(`Assalamualaikum, mengenai order ${order.orderNumber} anda di BookingKuih...`)}`}
                    target="_blank" rel="noreferrer">WhatsApp</a>
                  <button type="button" className="apple-btn-primary bk-btn-small" aria-haspopup="dialog"
                    onClick={() => void openDetail(order)}>Butiran</button>
                </div>
              </article>
            ))
          )}
        </section>
      ) : activeTab === 'customers' ? (
        !summary || summary.byCustomer.length === 0 ? (
          <EmptyState text={hasFilters ? 'Tiada pelanggan sepadan dengan carian atau tapisan.' : 'Belum ada tempahan pelanggan.'} />
        ) : (
          <section className="bk-card mk-order-customers" role="tabpanel">
            <div className="mk-row">
              <h2>Ringkasan pelanggan ({summary.byCustomer.length})</h2>
              <small>{summary.totals.orderCount} tempahan · {summary.totals.totalJars} balang</small>
            </div>
            {summary.byCustomer.map((customer) => (
              <article className="mk-customer-card" key={customer.customerKey}>
                <header className="mk-customer-head">
                  <span className="mk-customer-avatar" aria-hidden="true">
                    {customerInitials(customer.customerName)}
                  </span>
                  <div className="mk-customer-id">
                    <h3>{customer.customerName}</h3>
                    <small>{customer.customerPhone} · {customer.orderCount} tempahan</small>
                  </div>
                  <span className="mk-customer-jars">{customer.totalJars} balang</span>
                </header>

                <dl className="mk-customer-money">
                  <div>
                    <dt>Jumlah jualan</dt>
                    <dd>{formatRM(customer.totalSalesSen)}</dd>
                  </div>
                  <div>
                    <dt>Baki belum bayar</dt>
                    <dd className={customer.balanceSen > 0 ? 'is-due' : 'is-paid'}>
                      {customer.balanceSen > 0 ? formatRM(customer.balanceSen) : 'Selesai'}
                    </dd>
                  </div>
                </dl>

                <div className="mk-customer-items">
                  <span className="mk-customer-label">Produk</span>
                  <ul>
                    {customer.items.map((item, index) => (
                      <li key={`${item.productName}-${index}`}>
                        <span>{item.productName}</span>
                        <strong>× {item.quantity}</strong>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mk-customer-actions">
                  <a
                    className="mk-btn-whatsapp bk-btn-small"
                    href={`https://wa.me/${whatsappDigits(customer.customerPhone)}?text=${encodeURIComponent(`Assalamualaikum ${customer.customerName}, mengenai tempahan kuih raya anda (${customer.totalJars} balang, jumlah ${formatRM(customer.totalSalesSen)})...`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp
                  </a>
                </div>
              </article>
            ))}
          </section>
        )
      ) : !summary || summary.byProduct.length === 0 ? (
        <EmptyState text={hasFilters ? 'Tiada produk kuih sepadan dengan carian atau tapisan.' : 'Belum ada tempahan kuih.'} />
      ) : (
        <section className="bk-card mk-order-products" role="tabpanel">
          <div className="mk-row">
            <h2>Total mengikut produk kuih ({summary.byProduct.length})</h2>
            <small>{summary.totals.totalJars} balang keseluruhan</small>
          </div>
          {summary.byProduct.map((row, index) => (
            <article key={row.productName}>
              <span className="mk-rank-num">{String(index + 1).padStart(2, '0')}</span>
              <div className="mk-order-product-main">
                <h3>
                  {row.productName}
                </h3>
                <small>{row.orderCount} tempahan</small>
                <progress aria-hidden="true" max={maxProductJars} value={row.totalJars} />
              </div>
              <div className="mk-order-product-stats">
                <strong>{row.totalJars} balang</strong>
                <small>{formatRM(row.totalSalesSen)}</small>
              </div>
            </article>
          ))}
          <footer className="mk-summary-foot">
            <span>Jumlah produk kuih</span>
            <strong>{summary.totals.totalJars} balang · {formatRM(productSalesTotalSen)}</strong>
          </footer>
        </section>
      )}

      {showingCustomerOrders && total > 20 ? (
        <div className="bk-toolbar" style={{ marginTop: 14 }}>
          <button type="button" className="apple-btn-secondary bk-btn-small" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Sebelumnya
          </button>
          <span style={{ fontSize: 13.5 }}>Halaman {page} ({total} tempahan)</span>
          <button type="button" className="apple-btn-secondary bk-btn-small" disabled={page * 20 >= total} onClick={() => setPage((p) => p + 1)}>
            Seterusnya
          </button>
        </div>
      ) : null}

      {selected ? (
        <dialog
          ref={detail}
          className="mk-detail"
          aria-labelledby="order-title"
          onClose={() => setSelected(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) detail.current?.close()
          }}
        >
          <div className="mk-detail-shell">
            <header className="mk-detail-head">
              <div className="mk-detail-title">
                <div className="mk-detail-title-row">
                  <h2 id="order-title">{selected.orderNumber}</h2>
                  <span className="mk-detail-source">
                    {selected.source === 'manual' ? 'Tempahan manual' : 'Tempahan dalam talian'}
                  </span>
                </div>
                <p className="mk-detail-meta">
                  Dicipta {formatDateTime(selected.createdAt)} · Kemas kini {formatDateTime(selected.updatedAt)}
                </p>
                <div className="mk-detail-badges">
                  <PaymentBadge status={selected.paymentStatus} />
                  <OrderBadge status={selected.orderStatus} />
                </div>
              </div>
              <div className="mk-detail-head-actions">
                <a
                  className="mk-btn-whatsapp bk-btn-small"
                  href={`https://wa.me/${whatsappDigits(selected.customerPhone)}?text=${encodeURIComponent(`Assalamualaikum, mengenai order ${selected.orderNumber} anda di BookingKuih...`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  WhatsApp
                </a>
                <button type="button" className="apple-btn-secondary bk-btn-small" onClick={() => detail.current?.close()}>
                  Tutup
                </button>
              </div>
            </header>

            <div className="mk-detail-body">
              <dl className="mk-detail-kpis">
                <div>
                  <dt>Jumlah tempahan</dt>
                  <dd>{formatRM(selected.totalSen)}</dd>
                  <small>{detailTotalJars} balang · {selected.items.length} produk</small>
                </div>
                <div>
                  <dt>Sudah dibayar</dt>
                  <dd>{formatRM(selected.amountPaidSen)}</dd>
                  <small>{PAYMENT_STATUS_LABELS[selected.paymentStatus]}</small>
                </div>
                <div>
                  <dt>Baki bayaran</dt>
                  <dd className={detailBalanceSen > 0 ? 'mk-kpi-warn' : ''}>{formatRM(detailBalanceSen)}</dd>
                  <small>{detailBalanceSen === 0 ? 'Bayaran selesai' : 'Perlu dikutip'}</small>
                </div>
                <div>
                  <dt>Status tempahan</dt>
                  <dd>{ORDER_STATUS_LABELS[selected.orderStatus]}</dd>
                  <small>{FULFILLMENT_LABELS[selected.fulfillmentMethod]}</small>
                </div>
              </dl>

              <section className="bk-card mk-detail-card">
                <header className="mk-detail-card-head">
                  <DetailIcon name="user" />
                  <div>
                    <h3>Maklumat pelanggan</h3>
                    <p>Butiran hubungan dan catatan pelanggan untuk tempahan ini.</p>
                  </div>
                </header>
                <div className="mk-detail-grid">
                  <DetailField label="Nama pelanggan" value={selected.customerName} />
                  <DetailField label="No. telefon" value={selected.customerPhone} />
                  <DetailField
                    label="E-mel pelanggan"
                    value={selected.customerEmail || 'Tiada e-mel'}
                    muted={!selected.customerEmail}
                  />
                  <DetailField
                    label="Sumber tempahan"
                    value={selected.source === 'manual' ? 'Manual (oleh peniaga)' : 'Dalam talian (kedai)'}
                  />
                  <DetailField
                    label="Nota pelanggan"
                    value={selected.notes || 'Tiada nota daripada pelanggan.'}
                    multiline
                    muted={!selected.notes}
                  />
                </div>
              </section>

              <section className="bk-card mk-detail-card">
                <header className="mk-detail-card-head">
                  <DetailIcon name="delivery" />
                  <div>
                    <h3>Penerimaan &amp; pembayaran</h3>
                    <p>Kaedah serahan dan pengesahan bukti bayaran.</p>
                  </div>
                </header>
                <div className="mk-detail-grid">
                  <DetailField label="Cara penerimaan" value={FULFILLMENT_LABELS[selected.fulfillmentMethod]} />
                  <DetailField label="Kaedah pembayaran" value={PAYMENT_METHOD_LABELS[selected.paymentMethod]} />
                  <DetailField label="Status bayaran semasa" value={PAYMENT_STATUS_LABELS[selected.paymentStatus]} />
                  <DetailField
                    label="Bukti bayaran"
                    muted={!detailLatestReceiptUrl}
                    value={
                      detailLatestReceiptUrl ? (
                        <a href={detailLatestReceiptUrl} target="_blank" rel="noreferrer">
                          Lihat bukti bayaran ↗
                        </a>
                      ) : (
                        'Belum dimuat naik'
                      )
                    }
                  />
                  {selected.fulfillmentMethod !== 'pickup' ? (
                    <DetailField
                      label="Alamat penghantaran"
                      value={selected.deliveryAddress || 'Tiada alamat penghantaran.'}
                      multiline
                      muted={!selected.deliveryAddress}
                    />
                  ) : null}
                </div>
              </section>

              <section className="bk-card mk-detail-card">
                <header className="mk-detail-card-head">
                  <DetailIcon name="sliders" />
                  <div>
                    <h3>Sejarah pembayaran</h3>
                    <p>Semak setiap resit deposit, baki atau bayaran penuh secara berasingan.</p>
                  </div>
                </header>
                {selected.payments.length === 0 ? (
                  <p className="mk-summary-note" style={{ marginTop: 14 }}>
                    {selected.paymentProofUrl
                      ? 'Tiada resit dalam lejar baharu. Bukti bayaran lama masih boleh dilihat pada bahagian penerimaan di atas.'
                      : 'Pelanggan belum memuat naik resit bayaran.'}
                  </p>
                ) : (
                  <div style={{ marginTop: 8 }}>
                    {selected.payments.map((payment) => (
                      <article
                        key={payment.id}
                        style={{ padding: '14px 0', borderBottom: '1px solid rgba(0,0,0,0.06)' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                          <div>
                            <strong>{ORDER_PAYMENT_KIND_LABELS[payment.kind]} · {formatRM(payment.amountSen)}</strong>
                            <div style={{ color: '#6e6e73', fontSize: 12.5, marginTop: 4 }}>
                              Dihantar {formatDateTime(payment.createdAt)}
                              {payment.reviewedAt ? ` · Disemak ${formatDateTime(payment.reviewedAt)}` : ''}
                            </div>
                            <div style={{ marginTop: 6 }}>
                              <a href={payment.proofUrl} target="_blank" rel="noreferrer">Lihat resit ↗</a>
                            </div>
                            {payment.status === 'rejected' && payment.rejectionReason ? (
                              <p style={{ color: '#b42318', fontSize: 13, marginTop: 6 }}>
                                Sebab ditolak: {payment.rejectionReason}
                              </p>
                            ) : null}
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span className={`apple-badge ${PAYMENT_RECEIPT_BADGE[payment.status]}`}>
                              {ORDER_PAYMENT_STATUS_LABELS[payment.status]}
                            </span>
                            <div className="bk-actions" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
                              {payment.status !== 'approved' ? (
                                <button
                                  type="button"
                                  className="apple-btn-primary bk-btn-small"
                                  disabled={reviewingPaymentId !== null}
                                  onClick={() => void reviewPayment(payment.id, 'approved')}
                                >
                                  {reviewingPaymentId === payment.id
                                    ? 'Menyimpan…'
                                    : payment.status === 'pending_review' ? 'Luluskan' : 'Tukar kepada lulus'}
                                </button>
                              ) : null}
                              {payment.status !== 'rejected' ? (
                                <button
                                  type="button"
                                  className="apple-btn-secondary bk-btn-small"
                                  disabled={reviewingPaymentId !== null}
                                  onClick={() => void reviewPayment(payment.id, 'rejected')}
                                >
                                  {payment.status === 'pending_review' ? 'Tolak' : 'Tukar kepada tolak'}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                        {rejectingPaymentId === payment.id ? (
                          <div style={{ marginTop: 12 }}>
                            <label className="apple-label" htmlFor={`reject-${payment.id}`}>Sebab penolakan</label>
                            <textarea
                              id={`reject-${payment.id}`}
                              className="apple-input"
                              rows={2}
                              maxLength={500}
                              value={rejectionReason}
                              onChange={(event) => setRejectionReason(event.target.value)}
                              placeholder="Contoh: jumlah pada resit tidak sepadan dengan bayaran."
                            />
                            <div className="bk-actions" style={{ marginTop: 8 }}>
                              <button
                                type="button"
                                className="apple-btn-primary bk-btn-small"
                                disabled={reviewingPaymentId !== null}
                                onClick={() => void reviewPayment(payment.id, 'rejected')}
                              >
                                {reviewingPaymentId === payment.id ? 'Menyimpan…' : 'Sahkan tolak'}
                              </button>
                              <button
                                type="button"
                                className="apple-btn-secondary bk-btn-small"
                                disabled={reviewingPaymentId !== null}
                                onClick={() => {
                                  setRejectingPaymentId(null)
                                  setRejectionReason('')
                                }}
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    ))}
                  </div>
                )}
                {selected.payments.length > 0
                  && selected.paymentProofUrl
                  && !selected.payments.some((payment) => payment.proofUrl === selected.paymentProofUrl) ? (
                    <p className="mk-summary-note" style={{ marginTop: 12 }}>
                      Bukti bayaran lama:{' '}
                      <a href={selected.paymentProofUrl} target="_blank" rel="noreferrer">
                        Lihat resit terdahulu ↗
                      </a>
                    </p>
                  ) : null}
                {error ? <ErrorBox message={error} /> : null}
                {success ? <SuccessBox message={success} /> : null}
              </section>

              <section className="bk-card mk-detail-card">
                <header className="mk-detail-card-head">
                  <DetailIcon name="bag" />
                  <div>
                    <h3>Barang ditempah</h3>
                    <p>{detailTotalJars} balang keseluruhan merangkumi {selected.items.length} jenis produk.</p>
                  </div>
                </header>
                <div className="mk-detail-table-wrap">
                  <table className="bk-table mk-detail-table">
                    <thead>
                      <tr>
                        <th>Produk</th>
                        <th className="bk-num">Kuantiti</th>
                        <th className="bk-num">Jumlah</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div className="mk-product-title-row">
                              <strong>{item.productName}</strong>
                              <span className={`apple-badge ${item.saleType === 'readystock' ? 'apple-badge-blue' : 'bk-badge-purple'}`}>
                                {SALE_TYPE_LABELS[item.saleType]}
                              </span>
                            </div>
                            <small>{item.piecesPerJar} biji/balang · {formatRM(item.unitPriceSen)}/balang</small>
                          </td>
                          <td className="bk-num">× {item.quantity}</td>
                          <td className="bk-num">{formatRM(item.lineTotalSen)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <dl className="mk-detail-totals">
                  <div>
                    <dt>Jumlah kecil ({detailTotalJars} balang)</dt>
                    <dd>{formatRM(selected.subtotalSen)}</dd>
                  </div>
                  <div>
                    <dt>Caj penghantaran</dt>
                    <dd>{formatRM(selected.deliveryFeeSen)}</dd>
                  </div>
                  <div className="is-total">
                    <dt>Jumlah keseluruhan</dt>
                    <dd>{formatRM(selected.totalSen)}</dd>
                  </div>
                  <div>
                    <dt>Sudah dibayar</dt>
                    <dd>{formatRM(selected.amountPaidSen)}</dd>
                  </div>
                  <div className={`is-balance${detailBalanceSen > 0 ? ' is-warn' : ''}`}>
                    <dt>Baki belum bayar</dt>
                    <dd>{formatRM(detailBalanceSen)}</dd>
                  </div>
                </dl>
              </section>

              <section className="bk-card mk-detail-card">
                <header className="mk-detail-card-head">
                  <DetailIcon name="sliders" />
                  <div>
                    <h3>Kemas kini status &amp; bayaran</h3>
                    <p>Ubah status bayaran, jumlah diterima, dan kemajuan tempahan pelanggan.</p>
                  </div>
                </header>
                <div className="mk-detail-grid">
                  <div className="apple-input-group">
                    <label className="apple-label" htmlFor="d-payment">Status bayaran</label>
                    <select
                      id="d-payment"
                      className="apple-input"
                      value={draftPaymentStatus}
                      disabled={selected.payments.length > 0}
                      onChange={(e) => {
                        const nextStatus = e.target.value as PaymentStatus
                        setDraftPaymentStatus(nextStatus)
                        // Keep the paid amount consistent with the selected status
                        // (the API rejects "fully_paid" unless the full total is recorded).
                        if (nextStatus === 'fully_paid' && selected) setDraftPaidRm(rmInputValue(selected.totalSen))
                        if (nextStatus === 'unpaid') setDraftPaidRm('0.00')
                      }}
                    >
                      {Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                    <small className="mk-detail-hint">
                      {selected.payments.length > 0
                        ? 'Status bayaran dikemas kini melalui semakan resit di atas.'
                        : 'Bayaran penuh mengisi jumlah tempahan secara automatik.'}
                    </small>
                  </div>
                  <div className="apple-input-group">
                    <label className="apple-label" htmlFor="d-order">Status tempahan</label>
                    <select
                      id="d-order"
                      disabled={selected.orderStatus === 'cancelled'}
                      className="apple-input"
                      value={draftOrderStatus}
                      onChange={(e) => setDraftOrderStatus(e.target.value as OrderStatus)}
                    >
                      {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                    <small className="mk-detail-hint">
                      {draftOrderStatus === 'cancelled'
                        ? 'Tempahan dibatalkan tidak boleh diaktifkan semula.'
                        : 'Pilih tahap semasa penyediaan atau penghantaran.'}
                    </small>
                  </div>
                  <div className="apple-input-group">
                    <label className="apple-label" htmlFor="d-paid">Jumlah sudah dibayar (RM)</label>
                    <div className="mk-input-addon">
                      <span>RM</span>
                      <input
                        id="d-paid"
                        className="apple-input"
                        inputMode="decimal"
                        value={draftPaidRm}
                        disabled={selected.payments.length > 0}
                        onChange={(e) => setDraftPaidRm(e.target.value)}
                      />
                    </div>
                    <small className="mk-detail-hint">
                      {selected.payments.length > 0
                        ? 'Jumlah dibayar dikira daripada resit yang diluluskan.'
                        : `Jumlah tempahan: ${formatRM(selected.totalSen)}`}
                    </small>
                  </div>
                  <div className="apple-input-group">
                    <label className="apple-label" htmlFor="d-balance">Baki bayaran (RM)</label>
                    <div className="mk-input-addon is-readonly">
                      <span>RM</span>
                      <input
                        id="d-balance"
                        className="apple-input"
                        value={rmInputValue(draftBalanceSen)}
                        readOnly
                        tabIndex={-1}
                      />
                    </div>
                    <small className="mk-detail-hint">
                      Dikira secara automatik berdasarkan bayaran diterima.
                    </small>
                  </div>
                </div>

                {error ? <ErrorBox message={error} /> : null}
                {success ? <SuccessBox message={success} /> : null}

                <div className="mk-detail-form-actions">
                  <button type="button" className="apple-btn-secondary" onClick={() => detail.current?.close()}>
                    Tutup
                  </button>
                  <button type="button" className="apple-btn-primary" disabled={savingDetail} onClick={() => void saveDetail()}>
                    {savingDetail ? 'Menyimpan…' : 'Simpan status'}
                  </button>
                </div>
              </section>
            </div>
          </div>
        </dialog>
      ) : null}
    </div>
  )
}

export default function MerchantOrders() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="merchant">
          <OrdersContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
