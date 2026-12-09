import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

const linkClass = "text-sm text-[#6F675D] transition-colors hover:text-[#849CA9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9]/40";

export default function Footer() {
  const { status } = useAuth();
  const isAuthenticated = status === "authenticated";

  return (
    <footer className="mt-auto w-full border-t border-[#D5C9B9]/70 bg-[#E2DACF]/55">
      <div className="footer-content mx-auto grid w-full max-w-[90rem] grid-cols-1 gap-9 px-5 py-10 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.35fr_0.8fr_1fr] lg:gap-14 lg:px-10 lg:py-12">
        <div className="max-w-md">
          <Link to="/" className="font-serif text-xl font-semibold tracking-[0.16em] text-[#332E29] transition-colors hover:text-[#849CA9]">
            MIN EMBROIDERY
          </Link>
          <p className="mt-3 text-sm leading-6 text-[#6F675D]">
            Những tác phẩm thêu và quà tặng thủ công được hoàn thiện tỉ mỉ, gửi trọn tâm ý qua từng đường kim.
          </p>
        </div>

        <nav aria-label="Khám phá">
          <h2 className="font-serif text-lg font-semibold text-[#332E29]">Khám phá</h2>
          <div className="mt-3 flex flex-col items-start gap-2.5">
            <Link to="/" className={linkClass}>Trang chủ</Link>
            <Link to="/products" className={linkClass}>Sản phẩm</Link>
            <Link to="/products?category=Tranh%20thêu" className={linkClass}>Tranh thêu</Link>
            <Link to="/products?category=Thiệp" className={linkClass}>Thiệp</Link>
          </div>
        </nav>

        <nav aria-label={isAuthenticated ? "Hỗ trợ mua hàng và tài khoản" : "Tài khoản"}>
          <h2 className="font-serif text-lg font-semibold text-[#332E29]">
            {isAuthenticated ? "Mua hàng & tài khoản" : "Tài khoản"}
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
            {isAuthenticated ? (
              <>
                <Link to="/cart" className={linkClass}>Giỏ hàng</Link>
                <Link to="/orders" className={linkClass}>Lịch sử mua hàng</Link>
                <Link to="/addresses" className={linkClass}>Địa chỉ giao hàng</Link>
                <Link to="/profile" className={linkClass}>Thông tin tài khoản</Link>
              </>
            ) : (
              <>
                <Link to="/login" className={linkClass}>Đăng nhập</Link>
                <Link to="/register" className={linkClass}>Đăng ký</Link>
              </>
            )}
          </div>
        </nav>
      </div>

      <div className="border-t border-[#D5C9B9]/65">
        <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-1 px-5 py-5 text-xs text-[#7A7369] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <p>© 2026 MIN EMBROIDERY</p>
          <p className="tracking-[0.12em] uppercase">Crafted with passion</p>
        </div>
      </div>
    </footer>
  );
}
