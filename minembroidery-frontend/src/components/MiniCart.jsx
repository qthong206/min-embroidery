import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckIcon } from "./CustomerIcon";

export default function MiniCart({ item, totalQuantity, onClose }) {
  const panel = useRef(null);
  const remaining = useRef(4000);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    if (hovered || focused) return;
    const started = Date.now();
    const timer = setTimeout(onClose, remaining.current);
    return () => { clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (Date.now() - started)); };
  }, [hovered, focused, onClose]);
  useEffect(() => {
    const outside = (event) => { if (!panel.current?.contains(event.target)) onClose(); };
    const escape = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [onClose]);
  return (
    <div ref={panel} className="mini-cart header-panel" role="status" aria-live="polite" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      <div className="mini-cart-confirm"><CheckIcon size={20} /><strong>Đã thêm vào giỏ hàng</strong><button type="button" className="header-icon-button" aria-label="Đóng thông báo giỏ hàng" onClick={onClose}>×</button></div>
      {item?.productName && <div className="mini-cart-item">
        {item.productImage && !imageFailed && <img src={item.productImage} alt="" onError={() => setImageFailed(true)} />}
        <div><p className="mini-cart-name">{item.productName}</p><p>SL {item.quantity} × {Number(item.productPrice).toLocaleString("vi-VN")}đ</p></div>
      </div>}
      <p className="mini-cart-total">Giỏ hàng có {totalQuantity} sản phẩm</p>
      <div className="mini-cart-actions"><Link to="/cart" onClick={onClose}>Xem giỏ hàng</Link><Link className="header-primary" to="/checkout" onClick={onClose}>Thanh toán</Link></div>
    </div>
  );
}
