import { useEffect, useState, type FormEvent } from 'react'
import village from '../../assets/images/malam-syawal.svg'
import { AppLayout } from '../../components/AppLayout'
import {
  DEFAULT_PAYMENT_INSTALLMENTS,
  MAX_PAYMENT_INSTALLMENTS,
  PAYMENT_METHOD_LABELS,
  api,
  buildInstallmentSchedule,
  formatRM,
  isValidPaymentInstallments,
  normalizePaymentInstallments,
  rmInputValue,
  senFromRMInput,
  splitInstallmentsEvenly,
  type PaymentMethod,
  type SaleType,
  type ShopResource,
} from '../../lib/api'
import {
  ErrorBox,
  ImageUploadField,
  LoadingState,
  PageHeader,
  RoleGuard,
  SuccessBox,
  errorText,
  toLocalInputValue,
} from './shared'

const ALL_PAYMENT_METHODS: PaymentMethod[] = ['manual_transfer', 'duitnow_qr', 'pay_at_pickup']

const PAYMENT_METHOD_HINTS: Record<PaymentMethod, string> = {
  manual_transfer: 'Pelanggan pindah ke akaun bank dan muat naik resit.',
  duitnow_qr: 'Pelanggan imbas kod QR kedai anda untuk membayar.',
  pay_at_pickup: 'Pelanggan bayar semasa mengambil tempahan.',
}

type ShopFormState = {
  name: string
  slug: string
  logoUrl: string | null
  whatsappPhone: string
  address: string
  bankInfo: string
  duitnowQrUrl: string | null
  isOrderOpen: boolean
  orderCloseAt: string
  saleType: SaleType
  preorderEnabled: boolean
  preorderClose: string
  preorderReady: string
  deliveryFee: string
  postageFee: string
  paymentMethods: string[]
  paymentInstallments: string[]
}

const INITIAL_FORM: ShopFormState = {
  name: '',
  slug: '',
  logoUrl: null,
  whatsappPhone: '',
  address: '',
  bankInfo: '',
  duitnowQrUrl: null,
  isOrderOpen: true,
  orderCloseAt: '',
  saleType: 'preorder',
  preorderEnabled: true,
  preorderClose: '',
  preorderReady: '',
  deliveryFee: '',
  postageFee: '',
  paymentMethods: [],
  paymentInstallments: DEFAULT_PAYMENT_INSTALLMENTS.map(String),
}

function parseInstallmentInputs(values: string[]): number[] | null {
  if (values.length < 1 || values.length > MAX_PAYMENT_INSTALLMENTS) return null
  const parsed: number[] = []
  for (const raw of values) {
    const trimmed = raw.trim()
    if (!/^\d+$/.test(trimmed)) return null
    parsed.push(Number(trimmed))
  }
  return isValidPaymentInstallments(parsed) ? parsed : null
}

function installmentInputSum(values: string[]): number {
  return values.reduce((sum, raw) => {
    const trimmed = raw.trim()
    return /^\d+$/.test(trimmed) ? sum + Number(trimmed) : sum
  }, 0)
}

function formFromShop(data: ShopResource): ShopFormState {
  return {
    name: data.name,
    slug: data.slug,
    logoUrl: data.logoUrl,
    whatsappPhone: data.whatsappPhone ?? '',
    address: data.address ?? '',
    bankInfo: data.bankInfo ?? '',
    duitnowQrUrl: data.duitnowQrUrl,
    isOrderOpen: data.isOrderOpen,
    orderCloseAt: toLocalInputValue(data.orderCloseAt),
    saleType: data.saleType,
    preorderEnabled: data.preorderEnabled,
    preorderClose: data.preorderClose ?? '',
    preorderReady: data.preorderReady ?? '',
    deliveryFee: rmInputValue(data.deliveryFeeSen),
    postageFee: rmInputValue(data.postageFeeSen),
    paymentMethods: data.paymentMethods,
    paymentInstallments: normalizePaymentInstallments(data.paymentInstallments).map(String),
  }
}

function formsEqual(a: ShopFormState, b: ShopFormState): boolean {
  return (
    a.name === b.name &&
    a.slug === b.slug &&
    a.logoUrl === b.logoUrl &&
    a.whatsappPhone === b.whatsappPhone &&
    a.address === b.address &&
    a.bankInfo === b.bankInfo &&
    a.duitnowQrUrl === b.duitnowQrUrl &&
    a.isOrderOpen === b.isOrderOpen &&
    a.orderCloseAt === b.orderCloseAt &&
    a.saleType === b.saleType &&
    a.preorderEnabled === b.preorderEnabled &&
    a.preorderClose === b.preorderClose &&
    a.preorderReady === b.preorderReady &&
    a.deliveryFee === b.deliveryFee &&
    a.postageFee === b.postageFee &&
    a.paymentMethods.length === b.paymentMethods.length &&
    a.paymentMethods.every((m, idx) => m === b.paymentMethods[idx]) &&
    a.paymentInstallments.length === b.paymentInstallments.length &&
    a.paymentInstallments.every((p, idx) => p === b.paymentInstallments[idx])
  )
}

function SectionIcon({ kind }: { kind: 'shop' | 'delivery' | 'payment' | 'schedule' }) {
  const paths = {
    shop: (
      <>
        <path d="M3 10V8l2-5h14l2 5v2a3 3 0 0 1-3 3 3 3 0 0 1-3-3 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" />
        <path d="M5 12v9h14v-9M9 21v-5h6v5" />
      </>
    ),
    delivery: (
      <>
        <path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z" />
        <circle cx="7.5" cy="17.5" r="2" />
        <circle cx="17.5" cy="17.5" r="2" />
      </>
    ),
    payment: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="3" />
        <path d="M3 10h18M7 15h4M15 15h2" />
      </>
    ),
    schedule: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M16 3v4M8 3v4M3 10h18M12 14v3l2 1" />
      </>
    ),
  }

  return (
    <span className="mk-shop-icon" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {paths[kind]}
      </svg>
    </span>
  )
}

function ShopForm() {
  const [shop, setShop] = useState<ShopResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [form, setForm] = useState<ShopFormState>(INITIAL_FORM)

  useEffect(() => {
    api
      .getShop()
      .then((data) => {
        setShop(data)
        setForm(formFromShop(data))
      })
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [])

  function updateField<K extends keyof ShopFormState>(key: K, value: ShopFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setSuccess('')
  }

  function togglePaymentMethod(method: string, checked: boolean) {
    setForm((prev) => ({
      ...prev,
      paymentMethods: checked
        ? prev.paymentMethods.includes(method)
          ? prev.paymentMethods
          : [...prev.paymentMethods, method]
        : prev.paymentMethods.filter((m) => m !== method),
    }))
    setSuccess('')
  }

  function handleReset() {
    if (!shop) return
    setForm(formFromShop(shop))
    setError('')
    setSuccess('')
  }

  function handleCopyLink(url: string) {
    void navigator.clipboard?.writeText(url)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSuccess('')

    const deliveryFeeSen = senFromRMInput(form.deliveryFee)
    if (deliveryFeeSen === null) {
      setError('Sila masukkan caj delivery yang sah (contoh: 0 atau 10.00).')
      return
    }

    const postageFeeSen = senFromRMInput(form.postageFee)
    if (postageFeeSen === null) {
      setError('Sila masukkan caj postage yang sah (contoh: 0 atau 10.00).')
      return
    }
    if (form.saleType === 'preorder' && form.preorderClose && form.preorderReady && form.preorderClose > form.preorderReady) {
      setError('Tarikh tutup pre-order mesti pada atau sebelum tarikh mula siap.')
      return
    }

    const parsedInstallments = parseInstallmentInputs(form.paymentInstallments)
    if (!parsedInstallments) {
      setError('Setiap peratus bayaran mesti nombor bulat antara 1 hingga 100 dan jumlah keseluruhan mesti tepat 100%.')
      return
    }

    const isPreorder = form.saleType === 'preorder'
    setSaving(true)
    try {
      const updated = await api.updateShop({
        name: form.name,
        slug: form.slug,
        logoUrl: form.logoUrl,
        whatsappPhone: form.whatsappPhone.trim() || null,
        address: form.address.trim() || null,
        bankInfo: form.bankInfo.trim() || null,
        duitnowQrUrl: form.duitnowQrUrl,
        isOrderOpen: form.isOrderOpen,
        orderCloseAt: form.orderCloseAt ? new Date(form.orderCloseAt).toISOString() : null,
        saleType: form.saleType,
        preorderEnabled: isPreorder ? form.preorderEnabled : false,
        preorderClose: isPreorder ? (form.preorderClose || null) : null,
        preorderReady: isPreorder ? (form.preorderReady || null) : null,
        deliveryFeeSen,
        postageFeeSen,
        paymentMethods: form.paymentMethods,
        paymentInstallments: parsedInstallments,
      })
      setShop(updated)
      setForm(formFromShop(updated))
      setSuccess('Maklumat kedai disimpan.')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  if (!shop && error) return <ErrorBox message={error} />

  const storefrontUrl = shop?.slug ? `${window.location.origin}/s/${shop.slug}` : ''
  const isDirty = shop ? !formsEqual(form, formFromShop(shop)) : false
  const slugChanged = Boolean(shop && form.slug.trim() !== shop.slug)
  const shopInitial = (form.name || shop?.name || 'K').trim().charAt(0).toUpperCase()

  return (
    <div className="mk-shop-page">
      <PageHeader
        title="Kedai saya"
        subtitle="Urus identiti kedai, penghantaran, pembayaran dan status tempahan."
      />

      <section className="mk-shop-hero" aria-label="Pratonton kedai">
        <img className="mk-shop-hero-bg" src={village} alt="" aria-hidden="true" />
        <div className="mk-shop-hero-top">
          <div className="mk-shop-avatar">
            {form.logoUrl ? (
              <img src={form.logoUrl} alt={`Logo ${form.name || 'kedai'}`} />
            ) : (
              <span>{shopInitial}</span>
            )}
          </div>
          <div className="mk-shop-hero-meta">
            <div className="mk-shop-hero-title-row">
              <h2>{form.name.trim() || 'Nama kedai anda'}</h2>
              <span className={`mk-shop-status ${form.isOrderOpen ? 'is-open' : 'is-closed'}`}>
                <span className="mk-shop-status-dot" aria-hidden="true" />
                {form.isOrderOpen ? 'Tempahan dibuka' : 'Tempahan ditutup'}
              </span>
            </div>
            <p className="mk-shop-hero-sub">
              {form.whatsappPhone.trim()
                ? `WhatsApp ${form.whatsappPhone.trim()}`
                : 'Tambah nombor WhatsApp supaya pelanggan mudah menghubungi anda.'}
            </p>
          </div>
        </div>

        {storefrontUrl ? (
          <div className="mk-shop-hero-link">
            <div className="mk-shop-hero-url">
              <span>Pautan kedai</span>
              <a href={storefrontUrl} target="_blank" rel="noreferrer">{storefrontUrl}</a>
              {slugChanged ? (
                <small>Pautan baharu akan aktif selepas anda simpan perubahan.</small>
              ) : null}
            </div>
            <div className="mk-shop-hero-btns">
              <button
                type="button"
                className="mk-shop-hero-copy"
                onClick={() => handleCopyLink(storefrontUrl)}
              >
                {copied ? 'Disalin ✓' : 'Salin pautan'}
              </button>
              <a
                className="mk-shop-hero-open"
                href={storefrontUrl}
                target="_blank"
                rel="noreferrer"
              >
                Lihat kedai ↗
              </a>
            </div>
          </div>
        ) : null}
      </section>

      <form onSubmit={handleSubmit} className="mk-shop-form">
        <div className="mk-shop-layout">
          <div className="mk-shop-col">
            <section className="bk-card mk-shop-card">
              <header className="mk-shop-card-head">
                <SectionIcon kind="shop" />
                <div>
                  <h2>Profil & jenama kedai</h2>
                  <p>Nama, pautan dan logo yang dilihat pelanggan di kedai anda.</p>
                </div>
              </header>

              <div className="bk-grid-2">
                <div className="apple-input-group">
                  <label className="apple-label" htmlFor="shop-name">Nama kedai</label>
                  <input
                    id="shop-name"
                    className="apple-input"
                    placeholder="Contoh: Kuih Raya Cik Siti"
                    value={form.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    required
                  />
                </div>
                <div className="apple-input-group">
                  <label className="apple-label" htmlFor="shop-slug">Nama pautan kedai</label>
                  <div className="mk-input-addon">
                    <span>/s/</span>
                    <input
                      id="shop-slug"
                      className="apple-input"
                      placeholder="kuih-cik-siti"
                      value={form.slug}
                      onChange={(e) => updateField('slug', e.target.value)}
                      required
                    />
                  </div>
                  <small className="mk-field-hint">Huruf kecil, nombor dan tanda sengkang (-) sahaja.</small>
                </div>
              </div>

              <ImageUploadField
                label="Logo kedai"
                value={form.logoUrl}
                onChange={(url) => updateField('logoUrl', url)}
                upload={(f) => api.uploadMerchantImage(f)}
                hint="Disyorkan segi empat sama (JPG, PNG atau WebP)."
                previewClassName="mk-preview-logo"
              />
            </section>

            <section className="bk-card mk-shop-card">
              <header className="mk-shop-card-head">
                <SectionIcon kind="delivery" />
                <div>
                  <h2>Hubungan & penghantaran</h2>
                  <p>Nombor hubungan, alamat pengambilan dan kadar caj penghantaran.</p>
                </div>
              </header>

              <div className="apple-input-group">
                <label className="apple-label" htmlFor="shop-whatsapp">Nombor WhatsApp</label>
                <input
                  type="tel"
                  id="shop-whatsapp"
                  className="apple-input"
                  placeholder="012-3456789"
                  value={form.whatsappPhone}
                  onChange={(e) => updateField('whatsappPhone', e.target.value)}
                />
                <small className="mk-field-hint">Dipaparkan di kedai supaya pelanggan boleh terus mesej anda.</small>
              </div>

              <div className="bk-grid-2 mk-shop-fee-grid">
                <div className="apple-input-group">
                  <label className="apple-label" htmlFor="shop-fee">Caj delivery</label>
                  <div className="mk-input-addon">
                    <span>RM</span>
                    <input
                      id="shop-fee"
                      className="apple-input"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={form.deliveryFee}
                      onChange={(e) => updateField('deliveryFee', e.target.value)}
                    />
                  </div>
                </div>
                <div className="apple-input-group">
                  <label className="apple-label" htmlFor="shop-postage-fee">Caj postage</label>
                  <div className="mk-input-addon">
                    <span>RM</span>
                    <input
                      id="shop-postage-fee"
                      className="apple-input"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={form.postageFee}
                      onChange={(e) => updateField('postageFee', e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <small className="mk-field-hint mk-shop-fee-hint">Masukkan 0 jika penghantaran adalah percuma.</small>

              <div className="apple-input-group">
                <label className="apple-label" htmlFor="shop-address">Alamat kedai / tempat pengambilan</label>
                <textarea
                  id="shop-address"
                  className="apple-input"
                  rows={3}
                  placeholder="Contoh: No. 12, Jalan Melur 4, Seksyen 7, Shah Alam"
                  value={form.address}
                  onChange={(e) => updateField('address', e.target.value)}
                />
              </div>
            </section>
          </div>

          <div className="mk-shop-col">
            <section className="bk-card mk-shop-card">
              <header className="mk-shop-card-head">
                <SectionIcon kind="schedule" />
                <div>
                  <h2>Status tempahan</h2>
                  <p>Kawal jenis jualan, pre-order dan tempahan untuk semua kuih.</p>
                </div>
              </header>

              <div className="apple-input-group">
                <span className="apple-label">Jenis jualan semua kuih</span>
                <div className="mk-sale-types" role="radiogroup" aria-label="Jenis jualan semua kuih">
                  <label className={`mk-sale-option${form.saleType === 'preorder' ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name="shopSaleType"
                      value="preorder"
                      checked={form.saleType === 'preorder'}
                      onChange={() => setForm((prev) => ({ ...prev, saleType: 'preorder', preorderEnabled: true }))}
                    />
                    <span>
                      <strong>Pre-Order</strong>
                      <small>Semua kuih ditempah awal dengan satu tarikh tutup dan tarikh siap.</small>
                    </span>
                  </label>
                  <label className={`mk-sale-option${form.saleType === 'readystock' ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name="shopSaleType"
                      value="readystock"
                      checked={form.saleType === 'readystock'}
                      onChange={() => setForm((prev) => ({ ...prev, saleType: 'readystock', preorderEnabled: false }))}
                    />
                    <span>
                      <strong>Ready Stock</strong>
                      <small>Semua kuih dijual sebagai stok sedia ada tanpa tarikh pre-order.</small>
                    </span>
                  </label>
                </div>
              </div>

              <label className={`mk-shop-switch-card ${form.isOrderOpen ? 'is-active' : ''}`}>
                <div>
                  <strong>Buka tempahan</strong>
                  <small>
                    {form.isOrderOpen
                      ? 'Pelanggan boleh memilih produk dan membuat tempahan.'
                      : 'Tempahan ditutup sementara; pelanggan hanya melihat menu.'}
                  </small>
                </div>
                <input
                  type="checkbox"
                  role="switch"
                  className="mk-switch"
                  checked={form.isOrderOpen}
                  onChange={(e) => updateField('isOrderOpen', e.target.checked)}
                />
              </label>

              {form.saleType === 'preorder' ? (
                <div className="mk-shop-preorder">
                  <label className={`mk-shop-switch-card ${form.preorderEnabled ? 'is-active' : ''}`}>
                    <div>
                      <strong>Buka Pre-Order</strong>
                      <small>
                        {form.preorderEnabled
                          ? 'Semua kuih boleh ditempah awal mengikut tarikh di bawah.'
                          : 'Pre-Order ditutup untuk semua kuih.'}
                      </small>
                    </div>
                    <input
                      type="checkbox"
                      role="switch"
                      className="mk-switch"
                      checked={form.preorderEnabled}
                      onChange={(e) => updateField('preorderEnabled', e.target.checked)}
                    />
                  </label>

                  <div className="bk-grid-2">
                    <div className="apple-input-group">
                      <div className="mk-label-row">
                        <label className="apple-label" htmlFor="shop-preorder-close">Hari terakhir tempahan</label>
                        {form.preorderClose ? (
                          <button
                            type="button"
                            className="mk-inline-clear"
                            onClick={() => updateField('preorderClose', '')}
                          >
                            Kosongkan
                          </button>
                        ) : null}
                      </div>
                      <input
                        id="shop-preorder-close"
                        type="date"
                        className="apple-input"
                        max={form.preorderReady || undefined}
                        value={form.preorderClose}
                        onChange={(e) => updateField('preorderClose', e.target.value)}
                      />
                    </div>
                    <div className="apple-input-group">
                      <div className="mk-label-row">
                        <label className="apple-label" htmlFor="shop-preorder-ready">Tarikh mula siap</label>
                        {form.preorderReady ? (
                          <button
                            type="button"
                            className="mk-inline-clear"
                            onClick={() => updateField('preorderReady', '')}
                          >
                            Kosongkan
                          </button>
                        ) : null}
                      </div>
                      <input
                        id="shop-preorder-ready"
                        type="date"
                        className="apple-input"
                        min={form.preorderClose || undefined}
                        value={form.preorderReady}
                        onChange={(e) => updateField('preorderReady', e.target.value)}
                      />
                    </div>
                  </div>
                  <small className="mk-field-hint">Tarikh tutup dan siap terpakai untuk semua kuih (waktu Malaysia). Kosongkan jika tiada tarikh.</small>
                </div>
              ) : (
                <small className="mk-field-hint">Mod Ready Stock: semua kuih dijual sebagai stok sedia ada tanpa tarikh pre-order.</small>
              )}

              <div className="apple-input-group mk-shop-order-close">
                <div className="mk-label-row">
                  <label className="apple-label" htmlFor="shop-close">Tarikh tutup tempahan</label>
                  {form.orderCloseAt ? (
                    <button
                      type="button"
                      className="mk-inline-clear"
                      onClick={() => updateField('orderCloseAt', '')}
                    >
                      Kosongkan
                    </button>
                  ) : null}
                </div>
                <input
                  id="shop-close"
                  type="datetime-local"
                  className="apple-input"
                  value={form.orderCloseAt}
                  onChange={(e) => updateField('orderCloseAt', e.target.value)}
                />
                <small className="mk-field-hint">Kosongkan jika tiada tarikh tutup automatik.</small>
              </div>
            </section>

            <section className="bk-card mk-shop-card">
              <header className="mk-shop-card-head">
                <SectionIcon kind="payment" />
                <div>
                  <h2>Pembayaran</h2>
                  <p>Tetapkan pilihan bayaran, kod DuitNow QR dan butiran akaun bank.</p>
                </div>
              </header>

              <fieldset className="mk-shop-payment">
                <legend className="apple-label">Kaedah pembayaran yang ditawarkan</legend>
                <div className="mk-pay-list">
                  {ALL_PAYMENT_METHODS.map((method) => {
                    const enabled = form.paymentMethods.includes(method)
                    return (
                      <div className={`mk-pay-card ${enabled ? 'is-active' : ''}`} key={method}>
                        <label className="mk-pay-toggle">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => togglePaymentMethod(method, e.target.checked)}
                          />
                          <div>
                            <strong>{PAYMENT_METHOD_LABELS[method]}</strong>
                            <small>{PAYMENT_METHOD_HINTS[method]}</small>
                          </div>
                        </label>

                        {enabled && method === 'manual_transfer' ? (
                          <div className="mk-pay-panel">
                            <div className="apple-input-group">
                              <label className="apple-label" htmlFor="shop-bank">Akaun bank untuk pindahan manual</label>
                              <textarea
                                id="shop-bank"
                                className="apple-input"
                                rows={3}
                                placeholder="Contoh: Maybank 123456789012 — Aisyah Binti Ahmad"
                                value={form.bankInfo}
                                onChange={(e) => updateField('bankInfo', e.target.value)}
                              />
                            </div>
                          </div>
                        ) : null}

                        {enabled && method === 'duitnow_qr' ? (
                          <div className="mk-pay-panel">
                            <ImageUploadField
                              label="Gambar DuitNow QR"
                              value={form.duitnowQrUrl}
                              onChange={(url) => updateField('duitnowQrUrl', url)}
                              upload={(f) => api.uploadMerchantImage(f)}
                              hint="Muat naik gambar kod QR yang jelas supaya mudah diimbas pelanggan."
                              previewClassName="mk-preview-qr"
                            />
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </fieldset>

              {(() => {
                const parsedSchedule = parseInstallmentInputs(form.paymentInstallments)
                const totalPercent = installmentInputSum(form.paymentInstallments)
                const isValidSchedule = parsedSchedule !== null
                const sampleSteps = parsedSchedule ? buildInstallmentSchedule(10000, 0, parsedSchedule) : []
                return (
                  <div className="mk-installments">
                    <div className="mk-installments-head">
                      <div>
                        <label className="apple-label" htmlFor="shop-installment-count">Jadual bayaran pelanggan</label>
                        <small className="mk-field-hint">
                          {form.saleType === 'readystock'
                            ? 'Mod Ready Stock sentiasa bayaran penuh (100%). Tetapan ini aktif apabila mod Pre-Order dipilih.'
                            : 'Tetapkan bilangan kali bayaran dan peratus bagi setiap bayaran (jumlah mesti 100%).'}
                        </small>
                      </div>
                      <select
                        id="shop-installment-count"
                        className="apple-input mk-installment-select"
                        value={form.paymentInstallments.length}
                        onChange={(e) => {
                          const count = Number(e.target.value)
                          updateField('paymentInstallments', splitInstallmentsEvenly(count).map(String))
                        }}
                      >
                        {Array.from({ length: MAX_PAYMENT_INSTALLMENTS }, (_, idx) => {
                          const count = idx + 1
                          return (
                            <option key={count} value={count}>
                              {count === 1 ? '1 kali (Penuh 100%)' : `${count} kali bayaran`}
                            </option>
                          )
                        })}
                      </select>
                    </div>

                    <div className="mk-installment-grid">
                      {form.paymentInstallments.map((value, index) => (
                        <div className="mk-installment-item" key={index}>
                          <label className="apple-label" htmlFor={`shop-inst-${index}`}>
                            {`Bayaran ${index + 1}`}
                          </label>
                          <div className="mk-input-addon">
                            <input
                              id={`shop-inst-${index}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={100}
                              step={1}
                              className="apple-input"
                              value={value}
                              onChange={(e) => {
                                const next = [...form.paymentInstallments]
                                next[index] = e.target.value
                                updateField('paymentInstallments', next)
                              }}
                              required
                            />
                            <span>%</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mk-installments-footer">
                      <span className={`mk-installment-total ${isValidSchedule ? 'is-ok' : 'is-error'}`}>
                        {`Jumlah: ${totalPercent}%${isValidSchedule ? ' ✓' : ' (mesti 100%)'}`}
                      </span>
                      {form.paymentInstallments.length > 1 ? (
                        <button
                          type="button"
                          className="mk-inline-clear"
                          onClick={() => updateField(
                            'paymentInstallments',
                            splitInstallmentsEvenly(form.paymentInstallments.length).map(String),
                          )}
                        >
                          Bahagi sama rata
                        </button>
                      ) : null}
                    </div>

                    {isValidSchedule && sampleSteps.length > 1 ? (
                      <p className="mk-installment-preview">
                        {'Contoh pesanan RM100.00: '}
                        {sampleSteps.map((step) => `Bayaran ${step.number} ${formatRM(step.amountSen)}`).join(' · ')}
                      </p>
                    ) : null}
                  </div>
                )
              })()}
            </section>
          </div>
        </div>

        <div className={`mk-shop-savebar ${isDirty ? 'is-dirty' : ''}`}>
          {error ? <ErrorBox message={error} /> : null}
          {success ? <SuccessBox message={success} /> : null}
          <div className="mk-shop-savebar-row">
            <span className="mk-shop-savebar-state">
              <span className="mk-shop-savebar-dot" aria-hidden="true" />
              {isDirty ? 'Ada perubahan belum disimpan' : 'Semua perubahan telah disimpan'}
            </span>
            <div className="mk-shop-savebar-btns">
              {isDirty ? (
                <button type="button" className="apple-btn-danger" onClick={handleReset} disabled={saving}>
                  Batal
                </button>
              ) : null}
              <button type="submit" className="apple-btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan perubahan'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

export default function ShopSettings() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="merchant">
          <ShopForm />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
