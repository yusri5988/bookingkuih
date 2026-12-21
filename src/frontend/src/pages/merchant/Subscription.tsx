import { useEffect, useState } from 'react'
import { AppLayout } from '../../components/AppLayout'
import { api, formatDate, formatRM, type MerchantSubscriptionResource, type SubscriptionPlanResource } from '../../lib/api'
import { ErrorBox, LoadingState, PageHeader, RoleGuard, errorText } from './shared'

const STATUS_LABELS: Record<MerchantSubscriptionResource['status'], string> = {
  trial: 'Percubaan',
  active: 'Aktif',
  expired: 'Tamat tempoh',
  suspended: 'Digantung',
  cancelled: 'Dibatalkan',
}

function SubscriptionContent() {
  const [subscription, setSubscription] = useState<MerchantSubscriptionResource | null>(null)
  const [plans, setPlans] = useState<SubscriptionPlanResource[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.mySubscription(), api.subscriptionPlans()])
      .then(([sub, planList]) => {
        setSubscription(sub)
        setPlans(planList)
      })
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div>
      <PageHeader title="Langganan" subtitle="Bayaran langganan BookingKuih diuruskan oleh pentadbir platform." />
      {error ? <ErrorBox message={error} /> : loading ? (
        <LoadingState />
      ) : (
        <>
          <section className="mk-subscription">
            <div>
              <p>Pakej semasa</p>
              <h2>
                {subscription
                  ? subscription.planName ?? (subscription.license ? 'Lesen TheBrainlogic' : 'Percubaan percuma')
                  : 'Tiada rekod langganan'}
              </h2>
            </div>
            {subscription && (
              <>
                <div>
                  <p>Tempoh langganan</p>
                  <strong>
                    {subscription.endsAt
                      ? `${formatDate(subscription.startsAt)} hingga ${formatDate(subscription.endsAt)}`
                      : `${formatDate(subscription.startsAt)} · Tiada had tempoh`}
                  </strong>
                </div>
                {subscription.license ? (
                  <div>
                    <p>Jenis lesen</p>
                    <strong className={`apple-badge ${subscription.license.kind === 'paid' ? 'apple-badge-green' : 'bk-badge-orange'}`}>
                      {subscription.license.kind === 'paid'
                        ? `Berbayar · ${formatRM(subscription.license.orderAmountMinor)}`
                        : 'Percuma (RM0)'}
                    </strong>
                    {subscription.license.orderNumber ? (
                      <small style={{ display: 'block', marginTop: 4 }}>
                        Pesanan {subscription.license.orderNumber} ({subscription.license.orderPaymentMethod})
                      </small>
                    ) : null}
                  </div>
                ) : null}
                <strong className="apple-badge">{STATUS_LABELS[subscription.status]}</strong>
                {['expired', 'suspended'].includes(subscription.status) && (
                  <p className="mk-notice">Langganan tidak aktif. Hubungi pentadbir platform untuk menyambung semula.</p>
                )}
              </>
            )}
          </section>
          <section className="bk-card mk-plans">
            <h2>Pakej tersedia</h2>
            {plans.length === 0 && <p>Belum ada pakej diterbitkan.</p>}
            {plans.map(plan => (
              <div key={plan.id} className="mk-row">
                <div>
                  <h3>{plan.name}</h3>
                  {plan.description && <small>{plan.description}</small>}
                </div>
                <div>
                  <strong>{formatRM(plan.priceSen)}</strong>
                  <small>{plan.durationDays} hari</small>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  )
}

export default function MerchantSubscription() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="merchant">
          <SubscriptionContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
