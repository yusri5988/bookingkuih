import { Navigate, Route, Routes } from 'react-router-dom'
import Login from './pages/Login'
import Register from './pages/Register'
import PasswordReset from './pages/PasswordReset'
import Profile from './pages/Profile'
import Storefront from './pages/storefront/Storefront'
import TrackOrder from './pages/storefront/TrackOrder'
import MerchantDashboard from './pages/merchant/Dashboard'
import MerchantShop from './pages/merchant/ShopSettings'
import MerchantProducts from './pages/merchant/Products'
import MerchantOrders from './pages/merchant/Orders'
import MerchantSubscription from './pages/merchant/Subscription'
import AdminDashboard from './pages/admin/Dashboard'
import AdminMerchants from './pages/admin/Merchants'
import AdminPlans from './pages/admin/Plans'

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/register/license" element={<Register requireLicense />} />
      <Route path="/forgot-password" element={<PasswordReset key="request" mode="request" />} />
      <Route path="/reset-password" element={<PasswordReset key="reset" mode="reset" />} />

      {/* Public storefront (customer, no account): /s/:slug and /:slug */}
      <Route path="/s/:slug" element={<Storefront />} />
      <Route path="/:slug" element={<Storefront />} />
      <Route path="/track/:token" element={<TrackOrder />} />

      {/* Account pages */}
      <Route path="/dashboard" element={<Navigate to="/merchant" replace />} />
      <Route path="/profile" element={<Profile />} />

      {/* Merchant panel (Admin Peniaga) */}
      <Route path="/merchant" element={<MerchantDashboard />} />
      <Route path="/merchant/shop" element={<MerchantShop />} />
      <Route path="/merchant/products" element={<MerchantProducts />} />
      <Route path="/merchant/orders" element={<MerchantOrders />} />
      <Route path="/merchant/subscription" element={<MerchantSubscription />} />

      {/* Admin Global panel */}
      <Route path="/admin" element={<AdminDashboard />} />
      <Route path="/admin/merchants" element={<AdminMerchants />} />
      <Route path="/admin/plans" element={<AdminPlans />} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}

export default App
