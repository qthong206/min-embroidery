import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

export default function MobileMenu({ user, status, onClose, onLogout }) {
  const panel = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector("button, input, a")?.focus();
    const keydown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      if (event.key === "Tab") {
        const nodes = [...panel.current.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled)')];
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [onClose]);
  return createPortal(<div className="mobile-menu-layer">
    <button className="mobile-menu-backdrop" type="button" aria-label="Đóng menu điều hướng" onClick={onClose} tabIndex={-1} />
    <div ref={panel} className="mobile-menu-panel" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title" id="mobile-menu-panel">
      <div className="mobile-menu-title"><strong id="mobile-menu-title">MIN EMBROIDERY</strong><button className="header-icon-button" type="button" aria-label="Đóng menu" onClick={onClose}>×</button></div>
      <nav aria-label="Điều hướng mobile"><Link to="/products?focus=search" onClick={onClose}>Tìm kiếm sản phẩm</Link><Link to="/" onClick={onClose}>Trang chủ</Link><Link to="/products" onClick={onClose}>Sản phẩm</Link><Link to="/cart" onClick={onClose}>Giỏ hàng</Link>
        {status === "authenticated" ? <><Link to="/orders" onClick={onClose}>Lịch sử mua hàng</Link><Link to="/addresses" onClick={onClose}>Địa chỉ giao hàng</Link><Link to="/profile" onClick={onClose}>Thông tin tài khoản</Link>{user?.role === "ADMIN" && <Link to="/admin" onClick={onClose}>Trang quản trị</Link>}<button type="button" onClick={onLogout}>Đăng xuất</button></> : <Link to="/login" onClick={onClose}>Đăng nhập</Link>}
      </nav>
    </div>
  </div>, document.body);
}
