import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const PasswordReset = lazy(() => import('./pages/PasswordReset'))
const Profile = lazy(() => import('./pages/Profile'))
const Storefront = lazy(() => import('./pages/storefront/Storefront'))
const Checkout = lazy(() => import('./pages/storefront/Checkout'))
const OrderConfirmation = lazy(() => import('./pages/storefront/OrderConfirmation'))
const TrackOrder = lazy(() => import('./pages/storefront/TrackOrder'))
const MerchantDashboard = lazy(() => import('./pages/merchant/Dashboard'))
const MerchantShop = lazy(() => import('./pages/merchant/ShopSettings'))
const MerchantProducts = lazy(() => import('./pages/merchant/Products'))
const MerchantOrders = lazy(() => import('./pages/merchant/Orders'))
const MerchantPayments = lazy(() => import('./pages/merchant/Payments'))
const MerchantSubscription = lazy(() => import('./pages/merchant/Subscription'))
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'))
const AdminMerchants = lazy(() => import('./pages/admin/Merchants'))
const AdminPlans = lazy(() => import('./pages/admin/Plans'))

function RouteFallback() {
  return (
    <div className="cf-loading-state">
      <div className="cf-spinner" />
    </div>
  )
}

function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/register/license" element={<Register requireLicense />} />
        <Route path="/forgot-password" element={<PasswordReset key="request" mode="request" />} />
        <Route path="/reset-password" element={<PasswordReset key="reset" mode="reset" />} />

        {/* Public storefront — separate route & page per purchase step */}
        <Route path="/s/:slug" element={<Storefront />} />
        <Route path="/s/:slug/checkout" element={<Checkout />} />
        <Route path="/s/:slug/order/:token" element={<OrderConfirmation />} />
        <Route path="/track/:token" element={<TrackOrder />} />

        {/* Account pages */}
        <Route path="/dashboard" element={<Navigate to="/merchant" replace />} />
        <Route path="/profile" element={<Profile />} />

        {/* Merchant panel (Admin Peniaga) */}
        <Route path="/merchant" element={<MerchantDashboard />} />
        <Route path="/merchant/shop" element={<MerchantShop />} />
        <Route path="/merchant/products" element={<MerchantProducts />} />
        <Route path="/merchant/orders" element={<MerchantOrders />} />
        <Route path="/merchant/payments" element={<MerchantPayments />} />
        <Route path="/merchant/subscription" element={<MerchantSubscription />} />

        {/* Admin Global panel */}
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/merchants" element={<AdminMerchants />} />
        <Route path="/admin/plans" element={<AdminPlans />} />

        {/* Root-slug storefront aliases */}
        <Route path="/:slug" element={<Storefront />} />
        <Route path="/:slug/checkout" element={<Checkout />} />
        <Route path="/:slug/order/:token" element={<OrderConfirmation />} />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  )
}

export default App
