import { Link } from "react-router-dom";

export default function ChatProductCard({ product, onNavigate }) {
  const soldOut = product.stock != null && product.stock <= 0;
  return (
    <Link to={`/product/${product.id}`} onClick={onNavigate} className={`chat-product-card${soldOut ? " is-sold-out" : ""}`}>
      <div className="chat-product-niche">
        {product.mainImage && <img src={product.mainImage} alt={product.name} loading="lazy" decoding="async" />}
        {soldOut && <span className="chat-product-stock">Hết hàng</span>}
      </div>
      <div className="chat-product-plaque">
        <span className="chat-product-name line-clamp-2">{product.name}</span>
        <strong className="chat-product-price">{Number(product.price).toLocaleString("vi-VN")}đ</strong>
      </div>
    </Link>
  );
}
