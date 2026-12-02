export function getPresetDates(presetKey, now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const format = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const toStr = format(now);
  if (presetKey === "7days") {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { from: format(start), to: toStr };
  }
  if (presetKey === "thisMonth") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: format(start), to: toStr };
  }
  // Default "30days"
  const start = new Date(now);
  start.setDate(now.getDate() - 29);
  return { from: format(start), to: toStr };
}

export function createAdminDashboardSession({
  adminDashboardService,
  normalizeError = (err) => ({
    message: err?.response?.data?.message || err?.message || "Lỗi hệ thống",
    code: err?.response?.data?.code,
  }),
  initialPreset = "30days",
  initialFrom,
  initialTo,
}) {
  let reqGen = 0;

  const defaultRange = getPresetDates(initialPreset);
  let state = {
    data: null,
    preset: initialPreset,
    from: initialFrom || defaultRange.from,
    to: initialTo || defaultRange.to,
    loading: false,
    error: null,
  };

  const listeners = new Set();
  const publish = (next) => {
    state = { ...state, ...next };
    listeners.forEach((fn) => fn());
  };

  function getSnapshot() {
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  async function loadDashboard() {
    const currentRequestId = ++reqGen;
    publish({ loading: true, error: null });
    try {
      const data = await adminDashboardService.getDashboard({
        from: state.from,
        to: state.to,
      });

      if (currentRequestId !== reqGen) {
        return; // Stale request, discard
      }

      publish({
        data,
        loading: false,
        error: null,
      });
    } catch (err) {
      if (currentRequestId !== reqGen) {
        return; // Stale error, discard
      }
      const parsed = normalizeError(err);
      publish({
        loading: false,
        error: parsed.message || "Không thể tải số liệu thống kê.",
      });
    }
  }

  function setPreset(presetKey) {
    if (presetKey === "custom") {
      publish({ preset: "custom" });
      return Promise.resolve();
    }
    const range = getPresetDates(presetKey);
    publish({
      preset: presetKey,
      from: range.from,
      to: range.to,
    });
    return loadDashboard();
  }

  function setCustomRange({ from, to }) {
    const nextFrom = typeof from === "string" ? from.trim() : state.from;
    const nextTo = typeof to === "string" ? to.trim() : state.to;
    publish({
      preset: "custom",
      from: nextFrom,
      to: nextTo,
    });
    return loadDashboard();
  }

  function retry() {
    return loadDashboard();
  }

  return {
    getSnapshot,
    subscribe,
    loadDashboard,
    setPreset,
    setCustomRange,
    retry,
  };
}
