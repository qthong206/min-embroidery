import { Routes, Route, Navigate } from "react-router-dom";
import RequireAuth from "./components/RequireAuth";
import RequireAdmin from "./components/RequireAdmin";
import StorefrontLayout from "./components/StorefrontLayout";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminPlaceholder from "./pages/admin/AdminPlaceholder";
import Home from "./pages/Home";
import ProductList from "./pages/ProductList";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyEmail from "./pages/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import MyOrders from "./pages/MyOrders";
import Profile from "./pages/Profile";
import Addresses from "./pages/Addresses";
import AdminOrders from "./pages/AdminOrders";

function App() {
  return (
    <Routes>
      {/* ── STOREFRONT (CUSTOMER & PUBLIC) ── */}
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<ProductList />} />
        <Route path="/product/:id" element={<ProductDetail />} />
        <Route element={<RequireAuth />}>
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders" element={<MyOrders />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/addresses" element={<Addresses />} />
        </Route>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<div className="pt-28 p-6 text-center text-[#7A7369]">Không tìm thấy trang.</div>} />
      </Route>

      {/* ── ADMIN PORTAL (REQUIRES ADMIN ROLE) ── */}
      <Route element={<RequireAdmin />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/orders" replace />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route
            path="products"
            element={
              <AdminPlaceholder
                title="Quản lý Sản phẩm"
                description="Quản lý danh sách sản phẩm, giá bán, biến thể và trạng thái hiển thị."
                icon="🧵"
              />
            }
          />
          <Route
            path="categories"
            element={
              <AdminPlaceholder
                title="Quản lý Danh mục"
                description="Tổ chức phân cấp danh mục sản phẩm và kích thước phù hợp."
                icon="🏷️"
              />
            }
          />
          <Route
            path="sizes"
            element={
              <AdminPlaceholder
                title="Kích thước"
                description="Quản lý các nhóm kích cỡ tiêu chuẩn cho sản phẩm thêu tay."
                icon="📐"
              />
            }
          />
          <Route
            path="customers"
            element={
              <AdminPlaceholder
                title="Khách hàng"
                description="Tra cứu lịch sử mua hàng và danh sách khách hàng thân thiết."
                icon="👥"
              />
            }
          />
          <Route
            path="expenses"
            element={
              <AdminPlaceholder
                title="Chi phí & Chi tiêu"
                description="Theo dõi chi phí vận hành, nguyên vật liệu và doanh số."
                icon="💰"
              />
            }
          />
          <Route
            path="dashboard"
            element={
              <AdminPlaceholder
                title="Dashboard Tổng quan"
                description="Báo cáo số liệu thống kê đơn hàng và doanh thu theo chu kỳ."
                icon="📊"
              />
            }
          />
          <Route
            path="recommendations"
            element={
              <AdminPlaceholder
                title="Gợi ý AI"
                description="Hệ thống gợi ý sản phẩm thông minh dựa trên hành vi mua sắm."
                icon="✨"
              />
            }
          />
          <Route
            path="chatbot"
            element={
              <AdminPlaceholder
                title="Chatbot AI"
                description="Cấu hình kịch bản và hỗ trợ khách hàng tự động với trợ lý AI."
                icon="🤖"
              />
            }
          />
        </Route>
      </Route>
    </Routes>
  );
}

export default App;