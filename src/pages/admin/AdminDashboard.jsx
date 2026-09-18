import { useState, useEffect } from "react";
import { adminDashboardApi } from "../../services/adminDashboardApi";
import { apiError } from "../../services/apiError";
import { createAdminDashboardSession } from "../../services/createAdminDashboardSession";

function formatMoney(amount) {
  if (amount == null) return "0đ";
  return `${Number(amount).toLocaleString("vi-VN")}đ`;
}

function formatDateDisplay(dateStr) {
  if (!dateStr) return "—";
  try {
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

const STATUS_CONFIG = {
  PENDING: {
    label: "Chờ thanh toán",
    color: "bg-amber-500",
    textColor: "text-amber-700",
    bgLight: "bg-amber-50",
  },
  PAID: {
    label: "Đã thanh toán",
    color: "bg-blue-500",
    textColor: "text-blue-700",
    bgLight: "bg-blue-50",
  },
  PROCESSING: {
    label: "Đang xử lý",
    color: "bg-indigo-500",
    textColor: "text-indigo-700",
    bgLight: "bg-indigo-50",
  },
  SHIPPING: {
    label: "Đang giao",
    color: "bg-purple-500",
    textColor: "text-purple-700",
    bgLight: "bg-purple-50",
  },
  COMPLETED: {
    label: "Hoàn tất",
    color: "bg-emerald-500",
    textColor: "text-emerald-700",
    bgLight: "bg-emerald-50",
  },
  CANCELLED: {
    label: "Đã hủy",
    color: "bg-rose-500",
    textColor: "text-rose-700",
    bgLight: "bg-rose-50",
  },
};

const inputCls =
  "bg-[#E9E4DB] rounded-xl px-3 py-1.5 text-xs text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]";

function NativeTrendChart({ dailySeries }) {
  const [hoverIndex, setHoverIndex] = useState(null);

  if (!dailySeries || dailySeries.length === 0) {
    return (
      <div className="h-60 flex items-center justify-center text-xs text-[#7A7369] font-serif italic">
        Chưa có dữ liệu trong khoảng thời gian này.
      </div>
    );
  }

  const maxVal = Math.max(
    ...dailySeries.map((d) => Math.max(d.completedRevenue || 0, d.expenseTotal || 0)),
    100000
  );

  const width = 600;
  const height = 220;
  const paddingX = 40;
  const paddingY = 30;

  const chartW = width - paddingX * 2;
  const chartH = height - paddingY * 2;

  const getX = (idx) =>
    paddingX + (dailySeries.length > 1 ? (idx / (dailySeries.length - 1)) * chartW : chartW / 2);
  const getY = (val) =>
    paddingY + chartH - (val / maxVal) * chartH;

  const revPoints = dailySeries.map((d, i) => `${getX(i)},${getY(d.completedRevenue || 0)}`);
  const expPoints = dailySeries.map((d, i) => `${getX(i)},${getY(d.expenseTotal || 0)}`);

  const revArea = [
    `${getX(0)},${paddingY + chartH}`,
    ...revPoints,
    `${getX(dailySeries.length - 1)},${paddingY + chartH}`,
  ].join(" ");

  const expArea = [
    `${getX(0)},${paddingY + chartH}`,
    ...expPoints,
    `${getX(dailySeries.length - 1)},${paddingY + chartH}`,
  ].join(" ");

  const hoverItem = hoverIndex !== null ? dailySeries[hoverIndex] : null;

  // Step for x-axis ticks to avoid crowding
  const tickStep = Math.max(1, Math.floor(dailySeries.length / 6));

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#849CA9]" />
            <span className="font-medium text-[#332E29]">Doanh thu</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#D48A7A]" />
            <span className="font-medium text-[#332E29]">Chi phí</span>
          </div>
        </div>

        {hoverItem && (
          <div className="text-xs bg-[#F3EFEB] px-3 py-1 rounded-xl shadow-sm border border-white/60 font-mono">
            <span className="text-[#A39B8F] mr-2">{hoverItem.date}</span>
            <span className="text-[#849CA9] font-bold mr-2">
              Thu: {formatMoney(hoverItem.completedRevenue)}
            </span>
            <span className="text-[#D48A7A] font-bold">
              Chi: {formatMoney(hoverItem.expenseTotal)}
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 min-w-[500px] overflow-visible"
        >
          {/* Background grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
            const y = paddingY + chartH * (1 - ratio);
            const val = maxVal * ratio;
            return (
              <g key={idx}>
                <line
                  x1={paddingX}
                  y1={y}
                  x2={width - paddingX}
                  y2={y}
                  stroke="#DED9D0"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                />
                <text
                  x={paddingX - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#A39B8F"
                  fontFamily="monospace"
                >
                  {(val / 1000).toFixed(0)}k
                </text>
              </g>
            );
          })}

          {/* Revenue Area & Line */}
          <polygon points={revArea} fill="#849CA9" fillOpacity="0.15" />
          <polyline
            points={revPoints.join(" ")}
            fill="none"
            stroke="#849CA9"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Expense Area & Line */}
          <polygon points={expArea} fill="#D48A7A" fillOpacity="0.15" />
          <polyline
            points={expPoints.join(" ")}
            fill="none"
            stroke="#D48A7A"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* X Axis ticks */}
          {dailySeries.map((d, i) => {
            if (i % tickStep !== 0 && i !== dailySeries.length - 1) return null;
            const x = getX(i);
            return (
              <text
                key={i}
                x={x}
                y={height - 8}
                textAnchor="middle"
                fontSize="9"
                fill="#A39B8F"
                fontFamily="monospace"
              >
                {formatDateDisplay(d.date)}
              </text>
            );
          })}

          {/* Hover interactive vertical line and points */}
          {dailySeries.map((d, i) => {
            const x = getX(i);
            const isHovered = hoverIndex === i;
            return (
              <g
                key={i}
                onMouseEnter={() => setHoverIndex(i)}
                onMouseLeave={() => setHoverIndex(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x - chartW / dailySeries.length / 2}
                  y={paddingY}
                  width={chartW / dailySeries.length}
                  height={chartH}
                  fill="transparent"
                />
                {isHovered && (
                  <>
                    <line
                      x1={x}
                      y1={paddingY}
                      x2={x}
                      y2={paddingY + chartH}
                      stroke="#849CA9"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <circle
                      cx={x}
                      cy={getY(d.completedRevenue || 0)}
                      r="4"
                      fill="#849CA9"
                    />
                    <circle
                      cx={x}
                      cy={getY(d.expenseTotal || 0)}
                      r="4"
                      fill="#D48A7A"
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [session] = useState(() =>
    createAdminDashboardSession({
      adminDashboardService: adminDashboardApi,
      normalizeError: apiError,
    })
  );

  const [state, setState] = useState(session.getSnapshot);

  // Custom date range inputs
  const [customFrom, setCustomFrom] = useState(state.from);
  const [customTo, setCustomTo] = useState(state.to);

  useEffect(() => {
    const unsub = session.subscribe(() => {
      const snap = session.getSnapshot();
      setState(snap);
      setCustomFrom(snap.from);
      setCustomTo(snap.to);
    });
    session.loadDashboard();
    return unsub;
  }, [session]);

  const handleApplyCustom = (e) => {
    e.preventDefault();
    session.setCustomRange({ from: customFrom, to: customTo });
  };

  const data = state.data;

  const estimatedNet = data?.estimatedNet ?? 0;
  const isNetPositive = estimatedNet > 0;
  const isNetNegative = estimatedNet < 0;

  const statusBreakdown = data?.orderStatusBreakdown || {};
  const totalOrders = data?.totalOrders ?? 0;

  return (
    <div className="space-y-8 animate-fadeIn pb-12">
      {/* ── HEADER & DATE FILTERS ── */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#DED9D0]/60 pb-6">
        <div>
          <span className="text-[11px] uppercase font-bold tracking-[0.2em] text-[#849CA9]">
            Báo cáo quản trị
          </span>
          <h1 className="text-3xl font-serif text-[#332E29] mt-0.5">
            Tổng quan Dashboard
          </h1>
          <p className="text-sm text-[#7A7369] mt-1">
            Số liệu thống kê doanh thu, chi phí, đơn hàng và xu hướng vận hành.
          </p>
        </div>

        {/* Date presets & custom picker */}
        <div className="flex flex-wrap items-center gap-2 bg-[#EBE7E0] p-1.5 rounded-2xl shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]">
          {[
            { key: "7days", label: "7 ngày qua" },
            { key: "30days", label: "30 ngày qua" },
            { key: "thisMonth", label: "Tháng này" },
            { key: "custom", label: "Tùy chọn" },
          ].map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => session.setPreset(preset.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                state.preset === preset.key
                  ? "bg-[#F3EFEB] text-[#332E29] shadow-[2px_2px_5px_rgba(135,125,110,0.2),_-2px_-2px_5px_rgba(255,255,255,0.8)]"
                  : "text-[#7A7369] hover:text-[#332E29]"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom range controls */}
      {state.preset === "custom" && (
        <form
          onSubmit={handleApplyCustom}
          className="flex flex-wrap items-center gap-3 p-4 bg-[#EBE7E0] rounded-2xl shadow-sm text-xs animate-fadeIn"
        >
          <div className="flex items-center gap-2">
            <span className="text-[#7A7369] font-medium">Từ:</span>
            <input
              type="date"
              className={inputCls}
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#7A7369] font-medium">Đến:</span>
            <input
              type="date"
              className={inputCls}
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="px-4 py-1.5 bg-[#849CA9] text-white font-semibold rounded-xl shadow-sm hover:bg-[#70A1B7] transition-all"
          >
            Áp dụng
          </button>
        </form>
      )}

      {/* ── ERROR BANNER ── */}
      {state.error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-2xl border border-red-200 text-sm flex items-center justify-between">
          <span>{state.error}</span>
          <button
            type="button"
            onClick={() => session.retry()}
            className="px-3 py-1 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── METRIC STATS CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* Doanh thu */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Doanh thu đơn hoàn tất
          </span>
          <div className="text-2xl font-serif font-bold text-[#D48A7A] mt-2 font-mono">
            {state.loading ? "—" : formatMoney(data?.completedRevenue)}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block">
            Chỉ từ các đơn COMPLETED
          </span>
        </div>

        {/* Chi phí */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Tổng chi phí
          </span>
          <div className="text-2xl font-serif font-bold text-[#332E29] mt-2 font-mono">
            {state.loading ? "—" : formatMoney(data?.expenseTotal)}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block">
            Các khoản chi đã ghi nhận
          </span>
        </div>

        {/* Chênh lệch thu - chi ước tính */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
              Chênh lệch thu - chi ước tính
            </span>
            <span
              className="text-xs cursor-help text-[#A39B8F]"
              title="Được tính từ doanh thu đơn hoàn tất trừ các khoản chi phí đã ghi nhận."
            >
              ⓘ
            </span>
          </div>
          <div
            className={`text-2xl font-serif font-bold mt-2 font-mono ${
              state.loading
                ? "text-[#332E29]"
                : isNetPositive
                ? "text-emerald-700"
                : isNetNegative
                ? "text-rose-700"
                : "text-[#332E29]"
            }`}
          >
            {state.loading ? "—" : formatMoney(estimatedNet)}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block truncate" title="Doanh thu hoàn tất trừ tổng chi phí">
            Doanh thu hoàn tất trừ chi phí
          </span>
        </div>

        {/* Tổng đơn hàng */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Tổng đơn hàng
          </span>
          <div className="text-2xl font-serif font-bold text-[#332E29] mt-2 font-mono">
            {state.loading ? "—" : totalOrders}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block">
            {data?.completedOrders ?? 0} hoàn tất • {data?.cancelledOrders ?? 0} đã hủy
          </span>
        </div>

        {/* Khách hàng mới */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Khách hàng mới
          </span>
          <div className="text-2xl font-serif font-bold text-[#332E29] mt-2 font-mono">
            {state.loading ? "—" : data?.newCustomers ?? 0}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block">
            Tài khoản đăng ký mới
          </span>
        </div>
      </div>

      {/* ── CHARTS & BREAKDOWN SECTION ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Thu vs Chi Trend Chart (Takes 2 cols on lg) */}
        <div className="lg:col-span-2 bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-[2rem] p-6 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#849CA9]">
                Xu hướng tài chính
              </span>
              <h3 className="text-lg font-serif text-[#332E29] mt-0.5">
                Doanh thu hoàn tất & Chi phí theo ngày
              </h3>
            </div>
            <span className="text-xs text-[#A39B8F] font-mono">
              {data?.from} ~ {data?.to}
            </span>
          </div>

          {state.loading ? (
            <div className="h-60 flex items-center justify-center">
              <div className="inline-block w-8 h-8 border-4 border-[#849CA9] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <NativeTrendChart dailySeries={data?.dailySeries} />
          )}
        </div>

        {/* Order Status Breakdown (Takes 1 col on lg) */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-[2rem] p-6 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60 flex flex-col justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#849CA9]">
              Phân bổ đơn hàng
            </span>
            <h3 className="text-lg font-serif text-[#332E29] mt-0.5 mb-5">
              Trạng thái đơn hàng
            </h3>

            <div className="space-y-3.5">
              {Object.entries(STATUS_CONFIG).map(([statusKey, cfg]) => {
                const count = statusBreakdown[statusKey] ?? 0;
                const pct =
                  totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0;
                return (
                  <div key={statusKey} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#332E29]">
                        {cfg.label}
                      </span>
                      <span className="font-mono text-[#7A7369]">
                        {count} đơn ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#E2DACF] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${cfg.color} transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 mt-6 border-t border-[#DED9D0]/60 text-xs text-[#7A7369] flex justify-between">
            <span>Tổng cộng:</span>
            <span className="font-bold text-[#332E29] font-mono">
              {totalOrders} đơn hàng
            </span>
          </div>
        </div>
      </div>

      {/* ── TOP SELLING PRODUCTS ── */}
      <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-[2rem] p-6 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#849CA9]">
              Top sản phẩm
            </span>
            <h3 className="text-lg font-serif text-[#332E29] mt-0.5">
              Sản phẩm bán chạy nhất (Đơn hoàn tất)
            </h3>
          </div>
          <span className="text-xs text-[#7A7369]">
            {data?.topProducts?.length ?? 0} sản phẩm ghi nhận
          </span>
        </div>

        {!data?.topProducts || data.topProducts.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#7A7369] font-serif italic">
            Chưa có đơn hàng hoàn tất nào trong khoảng thời gian này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#DED9D0]/70 text-[10px] font-bold uppercase tracking-[0.2em] text-[#A39B8F]">
                <tr>
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Tên sản phẩm</th>
                  <th className="py-3 px-4 text-center">Số lượng bán</th>
                  <th className="py-3 px-4 text-right">Đóng góp doanh thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED9D0]/40">
                {data.topProducts.map((p, idx) => (
                  <tr key={p.productId || idx} className="hover:bg-white/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#A39B8F]">
                      0{idx + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#332E29]">
                      {p.productName}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#849CA9]">
                      {p.quantitySold}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#D48A7A]">
                      {formatMoney(p.revenueContribution)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
