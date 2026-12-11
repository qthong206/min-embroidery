import { useState, useEffect, useRef } from "react";
import { adminDashboardApi } from "../../services/adminDashboardApi";
import { ChartIcon } from "../../components/CustomerIcon";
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
  PENDING: { label: "Chờ xác nhận", color: "bg-[#C5A55A]" },
  PROCESSING: { label: "Đang xử lý", color: "bg-[#5A9ABC]" },
  SHIPPING: { label: "Đang giao", color: "bg-[#4A6F7A]" },
  COMPLETED: { label: "Hoàn tất", color: "bg-[#5A9E5A]" },
  CANCELLED: { label: "Đã hủy", color: "bg-[#D48A7A]" },
};

function formatDateRange(date) {
  const parts = String(date || "").split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : "—";
}

const inputCls =
  "bg-[#E9E4DB] rounded-xl px-3 py-1.5 text-xs text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]";

function NativeTrendChart({ dailySeries }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const chartRef = useRef(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const element = chartRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [dailySeries?.length]);

  if (!dailySeries || dailySeries.length === 0) {
    return (
      <div className="h-60 flex items-center justify-center text-xs text-[#7A7369] font-sans italic">
        Chưa có dữ liệu trong khoảng thời gian này.
      </div>
    );
  }

  const maxVal = Math.max(
    ...dailySeries.map((d) => Math.max(d.completedRevenue || 0, d.expenseTotal || 0)),
    100000
  );

  // Round only the display scale; every plotted value remains unchanged.
  const rawStep = maxVal / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = ([1, 2, 5, 10].find((value) => value * magnitude >= rawStep) || 10) * magnitude;
  const scaleMax = Math.ceil(maxVal / step) * step;
  const height = 260;
  const paddingX = 44;
  const paddingY = 30;

  const chartW = width - paddingX * 2;
  const chartH = height - paddingY * 2;

  const getY = (val) =>
    paddingY + chartH - (val / scaleMax) * chartH;

  const bandWidth = chartW / dailySeries.length;
  const barWidth = Math.max(1, Math.min(18, bandWidth * 0.32));
  const getBarX = (index) => paddingX + bandWidth * (index + 0.5);

  const hoverItem = hoverIndex !== null ? dailySeries[hoverIndex] : null;

  // Step for x-axis ticks to avoid crowding
  const tickCount = Math.min(dailySeries.length, Math.max(2, Math.floor(chartW / 72)));
  const tickIndices = new Set(Array.from({ length: tickCount }, (_, index) => Math.round(index * (dailySeries.length - 1) / Math.max(1, tickCount - 1))));

  return (
    <div ref={chartRef} className="admin-trend-chart relative">
      <div className="admin-chart-legend flex items-center gap-4 mb-3">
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
          <div className="admin-chart-tooltip text-xs bg-[#F3EFEB] px-3 py-1 rounded-xl shadow-sm border border-white/60 font-sans">
            <span className="text-[#A39B8F] mr-2">{formatDateRange(hoverItem.date)}</span>
            <span className="text-[#849CA9] font-bold mr-2">
              Thu: {formatMoney(hoverItem.completedRevenue)}
            </span>
            <span className="text-[#D48A7A] font-bold">
              Chi: {formatMoney(hoverItem.expenseTotal)}
            </span>
          </div>
        )}
      </div>

      <div className="w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[260px] overflow-visible"
          role="img" aria-label="Biểu đồ doanh thu hoàn tất và chi phí theo ngày"
        >
          {/* Background grid lines */}
          {Array.from({ length: Math.round(scaleMax / step) + 1 }, (_, index) => index * step).map((val, idx) => {
            const y = getY(val);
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
                  fontSize="12"
                  fill="#A39B8F"
                  fontFamily="var(--font-sans)"
                >
                  {val === 0 ? "0" : val >= 1000000 ? `${(val / 1000000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}tr` : `${(val / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}k`}
                </text>
              </g>
            );
          })}

          {/* Grouped columns preserve each daily revenue/expense value. */}
          {dailySeries.map((day, index) => (
            <g key={day.date || index}>
              <rect x={getBarX(index) - barWidth - 1} y={getY(day.completedRevenue || 0)} width={barWidth} height={paddingY + chartH - getY(day.completedRevenue || 0)} rx="2" fill="#849CA9" />
              <rect x={getBarX(index) + 1} y={getY(day.expenseTotal || 0)} width={barWidth} height={paddingY + chartH - getY(day.expenseTotal || 0)} rx="2" fill="#D48A7A" />
            </g>
          ))}

          {/* X Axis ticks */}
          {dailySeries.map((d, i) => {
            if (!tickIndices.has(i)) return null;
            const x = getBarX(i);
            return (
              <text
                key={i}
                x={x}
                y={height - 8}
                textAnchor="middle"
                fontSize="12"
                fill="#A39B8F"
                fontFamily="var(--font-sans)"
              >
                {formatDateDisplay(d.date)}
              </text>
            );
          })}

          {/* Hover interactive vertical line and points */}
          {dailySeries.map((d, i) => {
            const x = getBarX(i);
            const isHovered = hoverIndex === i;
            return (
              <g
                key={i}
                onMouseEnter={() => setHoverIndex(i)}
                onMouseLeave={() => setHoverIndex(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x - bandWidth / 2}
                  y={paddingY}
                  width={bandWidth}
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
    <div className="admin-dashboard-page space-y-6 animate-fadeIn pb-12">
      {/* ── HEADER & DATE FILTERS ── */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#DED9D0]/60 pb-6">
        <div>
          <div className="flex items-center gap-3"><ChartIcon size={24} className="text-[#4F6875]" /><h1 className="text-[#332E29]">Tổng quan Dashboard</h1></div>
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
              type="date" aria-label="Từ ngày Dashboard"
              className={inputCls}
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#7A7369] font-medium">Đến:</span>
            <input
              type="date" aria-label="Đến ngày Dashboard"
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
          <p className="admin-selected-dates text-sm text-[#62564A]" aria-live="polite">Đang chọn: {formatDateRange(customFrom)} – {formatDateRange(customTo)}</p>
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
      <div className="admin-dashboard-kpis grid gap-4">
        {/* Doanh thu */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Doanh thu đơn hoàn tất
          </span>
          <div className="admin-kpi-revenue text-2xl font-sans font-bold mt-2">
            {state.loading ? "—" : formatMoney(data?.completedRevenue)}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block">
            Doanh thu từ các đơn đã hoàn tất
          </span>
        </div>

        {/* Chi phí */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Tổng chi phí
          </span>
          <div className="admin-kpi-expense text-2xl font-sans font-bold mt-2">
            {state.loading ? "—" : formatMoney(data?.expenseTotal)}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block">
            Các khoản chi đã ghi nhận
          </span>
        </div>

        {/* Thu - chi ước tính */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
              Thu - chi ước tính
            </span>
            <span
              className="text-xs cursor-help text-[#A39B8F]" tabIndex={0} aria-label="Giải thích thu chi ước tính"
              title="Được tính từ doanh thu đơn hoàn tất trừ các khoản chi phí đã ghi nhận."
            >
              ⓘ
            </span>
          </div>
          <div
            className={`text-2xl font-sans font-bold mt-2 font-sans ${
              state.loading
                ? "text-[#332E29]"
                : isNetPositive
                ? "text-[#3A6B3A]"
                : isNetNegative
                ? "text-[#934C3E]"
                : "text-[#332E29]"
            }`}
          >
            {state.loading ? "—" : formatMoney(estimatedNet)}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block" title="Doanh thu hoàn tất trừ tổng chi phí">
            Doanh thu hoàn tất trừ chi phí
          </span>
        </div>

        {/* Tổng đơn hàng */}
        <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-2xl p-5 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#A39B8F]">
            Tổng đơn hàng
          </span>
          <div className="text-2xl font-sans font-bold text-[#332E29] mt-2 font-sans">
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
          <div className="text-2xl font-sans font-bold text-[#332E29] mt-2 font-sans">
            {state.loading ? "—" : data?.newCustomers ?? 0}
          </div>
          <span className="text-[10px] text-[#7A7369] mt-1 block">
            Tài khoản đăng ký mới
          </span>
        </div>
      </div>

      {/* ── CHARTS & BREAKDOWN SECTION ── */}
      <div className="admin-dashboard-charts grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Thu vs Chi Trend Chart (Takes 2 cols on lg) */}
        <div className="lg:col-span-2 bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-[2rem] p-6 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-sans text-[#332E29] mt-0.5">
                Doanh thu hoàn tất & Chi phí theo ngày
              </h3>
            </div>
            <span className="text-xs text-[#A39B8F] font-sans">
              {formatDateRange(data?.from)} – {formatDateRange(data?.to)}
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
            <h3 className="text-lg font-sans text-[#332E29] mt-0.5 mb-5">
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
                      <span className="font-sans text-[#7A7369]">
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
            <span className="font-bold text-[#332E29] font-sans">
              {totalOrders} đơn hàng
            </span>
          </div>
        </div>
      </div>

      {/* ── TOP SELLING PRODUCTS ── */}
      <div className="bg-gradient-to-br from-[#EBE7E0] to-[#F5F2EE] rounded-[2rem] p-6 shadow-[6px_6px_15px_rgba(135,125,110,0.15),_-4px_-4px_12px_rgba(255,255,255,0.8)] border border-white/60">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-sans text-[#332E29] mt-0.5">
              Sản phẩm bán chạy nhất (Đơn hoàn tất)
            </h3>
          </div>
          <span className="text-xs text-[#7A7369]">
            {data?.topProducts?.length ?? 0} sản phẩm ghi nhận
          </span>
        </div>

        {!data?.topProducts || data.topProducts.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#7A7369] font-sans italic">
            Chưa có đơn hàng hoàn tất nào trong khoảng thời gian này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="admin-table-heading">
                <tr>
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Tên sản phẩm</th>
                  <th className="py-3 px-4 text-right">Số lượng bán</th>
                  <th className="py-3 px-4 text-right">Đóng góp doanh thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED9D0]/40">
                {data.topProducts.map((p, idx) => (
                  <tr key={p.productId || idx} className="hover:bg-white/40 transition-colors">
                    <td className="py-3 px-4 font-sans text-xs text-[#A39B8F]">
                      0{idx + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#332E29]">
                      {p.productName}
                    </td>
                    <td className="py-3 px-4 text-right font-sans font-bold text-[#849CA9]">
                      {p.quantitySold}
                    </td>
                    <td className="py-3 px-4 text-right font-sans font-bold text-[#D48A7A]">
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
