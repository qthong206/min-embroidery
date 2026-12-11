import { useEffect, useState } from "react";
import FilterSelect from "../../components/FilterSelect";
import { Link } from "react-router-dom";
import { adminAiMonitoringApi } from "../../services/adminAiMonitoringApi";
import { apiError } from "../../services/apiError";

const number = (value) => value == null ? "—" : Number(value).toLocaleString("vi-VN");
const panel = "rounded-[1.5rem] border border-[#D5C9B9]/70 bg-[#F8F5F0] p-5 min-w-0";

export default function AdminRecommendations() {
  const [days, setDays] = useState(30);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  useEffect(() => {
    let active = true;
    adminAiMonitoringApi.getRecommendationOverview({ days })
      .then((data) => { if (active) setState({ loading: false, data, error: "" }); })
      .catch((cause) => { if (active) setState({ loading: false, data: null, error: apiError(cause).message }); });
    return () => { active = false; };
  }, [days, attempt]);

  function changeDays(value) {
    setState({ loading: true, data: null, error: "" });
    setDays(value);
  }
  function retry() {
    setState({ loading: true, data: null, error: "" });
    setAttempt((value) => value + 1);
  }
  return <AdminRecommendationsView {...state} days={days} onDaysChange={changeDays} onRetry={retry} />;
}

export function AdminRecommendationsView({ loading, data, error, days, onDaysChange, onRetry }) {
  return <section className="admin-recommendations-panel space-y-6" aria-label="Theo dõi hệ thống gợi ý">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <h2 className="font-sans text-2xl">Hoạt động hệ thống gợi ý</h2>
        <p className="text-sm text-[#7A7369] mt-1">Hành vi mua sắm và tình trạng vector sản phẩm.</p>
      </div>
      <FilterSelect label="Khoảng thời gian" value={days} options={[7, 30, 90].map((value) => ({ value, label: `${value} ngày` }))} onChange={onDaysChange} />
    </div>
    {loading && <p role="status" className={panel}>Đang tải số liệu gợi ý...</p>}
    {!loading && error && <div role="alert" className={panel}>{error}
      <button type="button" onClick={onRetry} className="ml-2 text-[#607F91] underline">Thử lại</button>
    </div>}
    {!loading && !error && data && <>
      <div className="admin-rec-groups space-y-6">
        {[
          [`Trong ${days} ngày`, [["Lượt xem", data.period.views], ["Bản ghi mua hàng", data.period.purchases], ["Đơn hoàn tất", data.completedOrders?.period], ["Người dùng có hành vi", data.period.distinctUsers]]],
          ["Toàn thời gian", [["Lượt xem", data.allTime.views], ["Bản ghi mua hàng", data.allTime.purchases], ["Đơn hoàn tất", data.completedOrders?.allTime], ["Người dùng có hành vi", data.allTime.distinctUsers]]],
          ["Vector sản phẩm", [["Vector hợp lệ", data.embeddings.valid], ["Vector cũ hoặc không hợp lệ", data.embeddings.stale], ["Chưa có vector", data.embeddings.missing], ["Sản phẩm đang hoạt động", data.embeddings.activeProducts]]],
        ].map(([title, metrics]) => <section key={title} aria-label={title}>
          <h3 className="admin-rec-group-title">{title}</h3>
          <div className="admin-rec-metrics grid grid-cols-2 xl:grid-cols-4 gap-3">
            {metrics.map(([label, value]) => <div key={label} className={panel}><p className="text-sm text-[#62564A]">{label}</p><p className="font-sans mt-2">{number(value)}</p></div>)}
          </div>
        </section>)}
      </div>
      <details className="admin-rec-explanation">
        <summary><span className="font-semibold">Giải thích số liệu</span><span>Xem giải thích</span></summary>
        <div className="space-y-3 mt-3 text-sm text-[#62564A]">
          <p>Lượt xem và mua hàng là số bản ghi hành vi, không phải số lần hiển thị gợi ý, số đơn hay số lượng sản phẩm đã bán. Người dùng được đếm theo tài khoản có bất kỳ hành vi được ghi nhận; không tính phiên khách chưa có tài khoản. Vector chỉ thống kê sản phẩm đang hoạt động, kể cả hết hàng.</p>
          <p>Đơn hoàn tất được đếm từ các đơn có trạng thái hoàn tất. Số trong kỳ sử dụng thời điểm hoàn tất; số toàn thời gian gồm cả đơn hoàn tất cũ chưa có thời điểm này.</p>
        </div>
      </details>
      <div className={panel}>
        <h3 className="font-sans text-xl mb-3">Sản phẩm được xem nhiều trong {days} ngày</h3>
        {data.topViewedProducts.length ? <div className="overflow-x-auto">
          <table className="admin-rec-products-table w-full text-sm text-left"><colgroup><col style={{ width: 88 }} /><col /><col style={{ width: 112 }} /></colgroup>
            <thead className="admin-table-heading"><tr><th className="py-3 pr-3 text-left">Mã</th><th className="py-3 pr-3">Sản phẩm</th><th className="py-3 text-right">Lượt xem</th></tr></thead>
            <tbody>{data.topViewedProducts.map((item) => <tr key={item.id} className="border-b border-[#D5C9B9]/50">
              <td className="py-3 pr-3 text-left">{item.id}</td><td className="py-3 pr-3"><Link className="text-[#607F91] hover:underline" to={`/product/${item.id}`}>{item.name}</Link></td><td className="py-3 text-right">{number(item.count)}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="text-sm text-[#7A7369]">Chưa có lượt xem trong khoảng thời gian này.</p>}
      </div>
      <div className={panel}>
        <h3 className="font-sans text-xl mb-3">Cấu hình đang dùng</h3>
        <dl className="grid sm:grid-cols-2 gap-4 text-sm">
          {[
            ["Nhà cung cấp embedding", data.config.provider], ["Mô hình embedding", data.config.model],
            ["Phiên bản embedding", data.config.version], ["Ngưỡng tương đồng lịch sử mua", data.config.purchaseMinimumSimilarity],
            ["Trọng số nội dung (alpha)", data.config.alpha], ["Trọng số phổ biến (beta)", data.config.beta],
            ["Trọng số lượt xem", data.config.viewWeight], ["Trọng số mua hàng", data.config.purchaseWeight],
            ["Chu kỳ giảm một nửa trọng số (ngày)", data.config.halfLifeDays],
          ].map(([label, value]) => <div key={label}><dt className="text-[#7A7369]">{label}</dt><dd className="mt-1 font-semibold break-words">{value}</dd></div>)}
        </dl>
        <p className="text-xs text-[#7A7369] mt-4">Hệ thống chưa có cấu hình số chiều vector hoặc số lượng gợi ý K dùng chung. Số chiều được kiểm tra theo vector đã lưu, cùng nội dung và mô hình hiện tại.</p>
      </div>
    </>}
  </section>;
}
