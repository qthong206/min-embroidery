import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { addressApi } from "../services/addressApi";
import { apiError } from "../services/apiError";
import {
  validateAddress,
  sanitizeAddressPayload,
  resolveCreateAddressDefaults,
  resolveEditAddressDefaults,
} from "../services/addressValidation";
import { useAuth } from "../contexts/AuthContext";
import {
  geographyApi,
  findProvinceByName,
  findWardByName,
} from "../services/geographyApi";

const INITIAL_FORM = {
  customerName: "",
  phone: "",
  province: "",
  district: "",
  ward: "",
  detailAddress: "",
  isDefault: false,
};

export default function Addresses() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(null);

  // Geography state
  const [provinces, setProvinces] = useState([]);
  const [wards, setWards] = useState([]);
  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);
  const [geoError, setGeoError] = useState(null);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState(null);
  const [selectedWardCode, setSelectedWardCode] = useState(null);
  const [customProvince, setCustomProvince] = useState(null);
  const [customWard, setCustomWard] = useState(null);

  // Form modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Action status (delete / set-default)
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const fetchAddresses = useCallback(async () => {
    try {
      const data = await addressApi.getMyAddresses();
      setAddresses(Array.isArray(data) ? data : []);
      setPageError(null);
    } catch (err) {
      const parsed = apiError(err);
      setPageError(parsed.message || "Không thể tải danh sách địa chỉ. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    addressApi
      .getMyAddresses()
      .then((data) => {
        if (active) {
          setAddresses(Array.isArray(data) ? data : []);
          setPageError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          const parsed = apiError(err);
          setPageError(parsed.message || "Không thể tải danh sách địa chỉ. Vui lòng thử lại.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Load provinces from Geography API
  const loadProvinces = useCallback(async () => {
    setLoadingProvinces(true);
    setGeoError(null);
    try {
      const list = await geographyApi.getProvinces();
      setProvinces(list);
      return list;
    } catch (err) {
      setGeoError(err.message || "Không thể tải danh mục Tỉnh/Thành.");
      return [];
    } finally {
      setLoadingProvinces(false);
    }
  }, []);

  // Load wards for a specific province code
  const loadWards = useCallback(async (pCode) => {
    if (!pCode) {
      setWards([]);
      return [];
    }
    setLoadingWards(true);
    setGeoError(null);
    try {
      const list = await geographyApi.getWards(pCode);
      setWards(list);
      return list;
    } catch (err) {
      setGeoError(err.message || "Không thể tải danh mục Phường/Xã.");
      return [];
    } finally {
      setLoadingWards(false);
    }
  }, []);

  const handleOpenAddModal = async () => {
    setEditingId(null);
    setFormData(resolveCreateAddressDefaults(user, addresses.length === 0));
    setFieldErrors({});
    setFormError(null);
    setGeoError(null);
    setSelectedProvinceCode(null);
    setSelectedWardCode(null);
    setCustomProvince(null);
    setCustomWard(null);
    setWards([]);
    setIsModalOpen(true);

    if (provinces.length === 0) {
      await loadProvinces();
    }
  };

  const handleOpenEditModal = async (addr) => {
    setEditingId(addr.id);
    setFormData(resolveEditAddressDefaults(addr));
    setFieldErrors({});
    setFormError(null);
    setGeoError(null);
    setCustomProvince(addr.province || null);
    setCustomWard(addr.ward || null);
    setIsModalOpen(true);

    let currentProvinces = provinces;
    if (currentProvinces.length === 0) {
      currentProvinces = await loadProvinces();
    }

    if (addr.province && currentProvinces.length > 0) {
      const matchedProvince = findProvinceByName(currentProvinces, addr.province);
      if (matchedProvince) {
        setSelectedProvinceCode(matchedProvince.code);
        const wardList = await loadWards(matchedProvince.code);

        if (addr.ward && wardList.length > 0) {
          const matchedWard = findWardByName(wardList, addr.ward);
          if (matchedWard) {
            setSelectedWardCode(matchedWard.code);
          } else {
            setSelectedWardCode("custom");
          }
        }
      } else {
        setSelectedProvinceCode("custom");
        setSelectedWardCode("custom");
      }
    }
  };

  const handleCloseModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingId(null);
    setFormData(INITIAL_FORM);
    setFieldErrors({});
    setFormError(null);
    setGeoError(null);
    setSelectedProvinceCode(null);
    setSelectedWardCode(null);
    setCustomProvince(null);
    setCustomWard(null);
    setWards([]);
  };

  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleProvinceSelect = async (e) => {
    const val = e.target.value;
    setFieldErrors((prev) => ({ ...prev, province: undefined, ward: undefined }));

    if (!val) {
      setSelectedProvinceCode(null);
      setSelectedWardCode(null);
      setCustomProvince(null);
      setCustomWard(null);
      setWards([]);
      setFormData((prev) => ({ ...prev, province: "", ward: "" }));
      return;
    }

    if (val === "custom") {
      setSelectedProvinceCode("custom");
      return;
    }

    const pCode = Number(val);
    const selected = provinces.find((p) => p.code === pCode);
    if (selected) {
      setSelectedProvinceCode(pCode);
      setSelectedWardCode(null);
      setCustomProvince(null);
      setCustomWard(null);
      setFormData((prev) => ({ ...prev, province: selected.name, ward: "" }));
      await loadWards(pCode);
    }
  };

  const handleWardSelect = (e) => {
    const val = e.target.value;
    setFieldErrors((prev) => ({ ...prev, ward: undefined }));

    if (!val) {
      setSelectedWardCode(null);
      setCustomWard(null);
      setFormData((prev) => ({ ...prev, ward: "" }));
      return;
    }

    if (val === "custom") {
      setSelectedWardCode("custom");
      return;
    }

    const wCode = Number(val);
    const selected = wards.find((w) => w.code === wCode);
    if (selected) {
      setSelectedWardCode(wCode);
      setCustomWard(null);
      setFormData((prev) => ({ ...prev, ward: selected.name }));
    }
  };

  const handleRetryGeo = async () => {
    if (provinces.length === 0) {
      const list = await loadProvinces();
      if (selectedProvinceCode && selectedProvinceCode !== "custom") {
        await loadWards(selectedProvinceCode);
      } else if (list.length > 0 && formData.province) {
        const matched = findProvinceByName(list, formData.province);
        if (matched) {
          setSelectedProvinceCode(matched.code);
          await loadWards(matched.code);
        }
      }
    } else if (selectedProvinceCode && selectedProvinceCode !== "custom") {
      await loadWards(selectedProvinceCode);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const clientErrors = validateAddress(formData);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setSubmitting(true);
    const payload = sanitizeAddressPayload(formData);

    try {
      if (editingId) {
        await addressApi.updateAddress(editingId, payload);
      } else {
        await addressApi.createAddress(payload);
      }
      setIsModalOpen(false);
      setEditingId(null);
      setFormData(INITIAL_FORM);
      await fetchAddresses();
    } catch (err) {
      const parsed = apiError(err);
      if (parsed.fieldErrors && Object.keys(parsed.fieldErrors).length > 0) {
        setFieldErrors(parsed.fieldErrors);
      } else {
        setFormError(parsed.message || "Không thể lưu địa chỉ. Vui lòng thử lại.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDefault = async (id) => {
    setActionLoadingId(id);
    try {
      await addressApi.setDefaultAddress(id);
      await fetchAddresses();
    } catch (err) {
      const parsed = apiError(err);
      alert(parsed.message || "Không thể đặt làm địa chỉ mặc định.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = async (id) => {
    setActionLoadingId(id);
    try {
      await addressApi.deleteAddress(id);
      setDeleteConfirmId(null);
      await fetchAddresses();
    } catch (err) {
      const parsed = apiError(err);
      alert(parsed.message || "Không thể xóa địa chỉ này.");
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#EBE7E0] pt-28 pb-16 px-4 sm:px-6 flex flex-col items-center animate-fadeIn">
      <div className="w-full max-w-3xl">
        {/* Navigation back */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate("/profile")}
            className="text-xs uppercase tracking-widest text-[#A39B8F] hover:text-[#849CA9] transition-colors font-bold flex items-center gap-2"
          >
            <span>‹</span> Quay lại hồ sơ tài khoản
          </button>
        </div>

        {/* Page Container */}
        <div className="w-full bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] rounded-[2.5rem] p-[16px] shadow-[12px_16px_45px_rgba(135,125,110,0.2),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)]">
          <div className="w-full bg-[#ECE8E1] rounded-[2.2rem] p-6 sm:p-8 shadow-[inset_15px_15px_30px_rgba(125,115,100,0.35),_inset_-3px_-3px_12px_rgba(255,255,255,0.9)]">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#DED9D0]/60">
              <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#332E29]">
                  Địa chỉ giao hàng
                </h1>
                <p className="text-xs text-[#7A7369] mt-1">
                  Quản lý danh sách địa chỉ nhận hàng để thanh toán nhanh chóng và tiện lợi
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddModal}
                className="self-start sm:self-auto py-2.5 px-5 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-xs font-bold uppercase tracking-wider shadow-[0_4px_14px_rgba(132,156,169,0.35)] active:translate-y-0.5 transition-all flex items-center gap-2"
              >
                <span>+</span> Thêm địa chỉ mới
              </button>
            </div>

            {/* Error banner */}
            {pageError && (
              <div
                role="alert"
                className="mt-6 p-4 rounded-2xl bg-[#D48A7A]/15 border border-[#D48A7A]/30 text-[#A05A4A] text-sm flex items-center justify-between"
              >
                <span>{pageError}</span>
                <button
                  type="button"
                  onClick={fetchAddresses}
                  className="text-xs underline font-bold hover:text-[#849CA9]"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* Content area */}
            <div className="mt-6">
              {loading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#A39B8F]">
                  <div className="w-8 h-8 border-3 border-[#849CA9] border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-serif italic">Đang tải danh sách địa chỉ...</p>
                </div>
              ) : addresses.length === 0 ? (
                /* Empty state */
                <div className="py-16 text-center space-y-4">
                  <div className="w-16 h-16 mx-auto rounded-full bg-[#EBE7E0] flex items-center justify-center text-2xl shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)]">
                    📍
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-[#332E29] text-base">
                      Chưa có địa chỉ giao hàng nào
                    </h3>
                    <p className="text-xs text-[#7A7369] max-w-sm mx-auto mt-1">
                      Thêm địa chỉ nhận hàng để sẵn sàng đặt mua các tác phẩm thêu tay tinh tế.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenAddModal}
                    className="py-2.5 px-6 rounded-2xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-xs font-bold tracking-wider shadow-md transition-all inline-block"
                  >
                    + Thêm địa chỉ đầu tiên
                  </button>
                </div>
              ) : (
                /* Address cards list */
                <div className="space-y-4">
                  {addresses.map((addr) => {
                    const isDefault = Boolean(addr.isDefault);
                    const isLoadingAction = actionLoadingId === addr.id;

                    return (
                      <div
                        key={addr.id}
                        className={`p-5 rounded-2xl transition-all ${
                          isDefault
                            ? "bg-[#F3EFEB] border border-[#849CA9]/30 shadow-[4px_6px_16px_rgba(135,125,110,0.12),inset_1px_1px_2px_rgba(255,255,255,0.9)]"
                            : "bg-[#EBE7E0] border border-[#DED9D0]/60 shadow-[3px_4px_12px_rgba(135,125,110,0.08)] hover:border-[#849CA9]/20"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="space-y-1.5 flex-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="font-serif font-bold text-base text-[#332E29]">
                                {addr.customerName}
                              </span>
                              <span className="text-xs text-[#7A7369] font-mono">
                                ({addr.phone})
                              </span>
                              {isDefault && (
                                <span className="bg-[#849CA9] text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-sm">
                                  Mặc định
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-[#5C554B] leading-relaxed">
                              {addr.detailAddress ? `${addr.detailAddress}, ` : ""}
                              {addr.ward}
                              {addr.district ? `, ${addr.district}` : ""}
                              {`, ${addr.province}`}
                            </p>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-2 self-end sm:self-start pt-2 sm:pt-0">
                            {!isDefault && (
                              <button
                                type="button"
                                disabled={isLoadingAction}
                                onClick={() => handleSetDefault(addr.id)}
                                className="px-3 py-1.5 rounded-xl text-xs font-medium text-[#849CA9] hover:bg-[#849CA9]/15 border border-[#849CA9]/30 transition-all disabled:opacity-50"
                              >
                                {isLoadingAction ? "Đang xử lý..." : "Thiết lập mặc định"}
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isLoadingAction}
                              onClick={() => handleOpenEditModal(addr)}
                              className="px-3 py-1.5 rounded-xl text-xs font-medium text-[#7A7369] hover:text-[#332E29] hover:bg-[#DED9D0]/50 transition-all disabled:opacity-50"
                            >
                              Sửa
                            </button>

                            <button
                              type="button"
                              disabled={isLoadingAction}
                              onClick={() => setDeleteConfirmId(addr.id)}
                              className="px-3 py-1.5 rounded-xl text-xs font-medium text-[#D48A7A] hover:bg-[#D48A7A]/15 transition-all disabled:opacity-50"
                            >
                              Xóa
                            </button>
                          </div>
                        </div>

                        {/* Inline delete confirmation */}
                        {deleteConfirmId === addr.id && (
                          <div className="mt-4 pt-4 border-t border-[#DED9D0]/60 flex items-center justify-between gap-2 flex-wrap animate-fadeIn">
                            <p className="text-xs text-[#A05A4A] font-medium">
                              Bạn có chắc chắn muốn xóa địa chỉ này?
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isLoadingAction}
                                onClick={() => setDeleteConfirmId(null)}
                                className="px-3 py-1 rounded-xl text-xs font-medium text-[#7A7369] hover:bg-[#DED9D0]/40 transition-all"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={isLoadingAction}
                                onClick={() => handleDelete(addr.id)}
                                className="px-3 py-1 rounded-xl text-xs font-bold text-white bg-[#D48A7A] hover:bg-[#A05A4A] transition-all shadow-sm disabled:opacity-50"
                              >
                                {isLoadingAction ? "Đang xóa..." : "Xác nhận xóa"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg bg-[#F3EFEB] rounded-[2rem] p-6 sm:p-8 shadow-[12px_16px_45px_rgba(0,0,0,0.25)] border border-white/80 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-[#DED9D0]/60">
              <h2 className="text-xl font-serif font-bold text-[#332E29]">
                {editingId ? "Cập nhật địa chỉ" : "Thêm địa chỉ mới"}
              </h2>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={submitting}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7A7369] hover:bg-[#DED9D0]/50 hover:text-[#332E29] transition-colors"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="mt-4 space-y-4 overflow-y-auto pr-1 flex-1 text-left"
              noValidate
            >
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#D48A7A]/15 border border-[#D48A7A]/30 text-[#A05A4A] text-xs font-medium text-center"
                >
                  {formError}
                </div>
              )}

              {geoError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#D48A7A]/15 border border-[#D48A7A]/30 text-[#A05A4A] text-xs flex items-center justify-between"
                >
                  <span>{geoError}</span>
                  <button
                    type="button"
                    onClick={handleRetryGeo}
                    className="underline font-bold text-xs hover:text-[#332E29]"
                  >
                    Thử lại
                  </button>
                </div>
              )}

              {/* Tên & SĐT */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A7369] pl-1">
                    Tên người nhận *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={submitting}
                    placeholder="Ví dụ: Nguyễn Văn A"
                    value={formData.customerName}
                    onChange={(e) => handleFieldChange("customerName", e.target.value)}
                    className="w-full bg-[#E9E4DB] rounded-xl px-3.5 py-2.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] placeholder:text-[#A39B8F]"
                  />
                  {fieldErrors.customerName && (
                    <p className="text-[11px] text-[#A05A4A] pl-1 font-medium">
                      {fieldErrors.customerName}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A7369] pl-1">
                    Số điện thoại *
                  </label>
                  <input
                    type="tel"
                    required
                    disabled={submitting}
                    placeholder="Ví dụ: 0901234567"
                    value={formData.phone}
                    onChange={(e) => handleFieldChange("phone", e.target.value)}
                    className="w-full bg-[#E9E4DB] rounded-xl px-3.5 py-2.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] placeholder:text-[#A39B8F]"
                  />
                  {fieldErrors.phone && (
                    <p className="text-[11px] text-[#A05A4A] pl-1 font-medium">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>
              </div>

              {/* Tỉnh/thành (Select) & Phường/xã (Select) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Tỉnh / Thành */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A7369] pl-1 flex items-center justify-between">
                    <span>Tỉnh / Thành phố *</span>
                    {loadingProvinces && (
                      <span className="text-[9px] text-[#849CA9] font-normal animate-pulse">
                        Đang tải...
                      </span>
                    )}
                  </label>
                  <select
                    disabled={submitting || loadingProvinces}
                    value={selectedProvinceCode !== null ? selectedProvinceCode : ""}
                    onChange={handleProvinceSelect}
                    className="w-full bg-[#E9E4DB] rounded-xl px-3 py-2.5 text-xs text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {loadingProvinces
                        ? "-- Đang tải danh sách Tỉnh/Thành... --"
                        : "-- Chọn Tỉnh / Thành phố --"}
                    </option>
                    {provinces.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                    {customProvince &&
                      !provinces.some((p) => p.name.toLowerCase() === customProvince.toLowerCase()) && (
                        <option value="custom">{customProvince} (Hiện tại)</option>
                      )}
                  </select>
                  {fieldErrors.province && (
                    <p className="text-[11px] text-[#A05A4A] pl-1 font-medium">
                      {fieldErrors.province}
                    </p>
                  )}
                </div>

                {/* Phường / Xã */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A7369] pl-1 flex items-center justify-between">
                    <span>Phường / Xã *</span>
                    {loadingWards && (
                      <span className="text-[9px] text-[#849CA9] font-normal animate-pulse">
                        Đang tải...
                      </span>
                    )}
                  </label>
                  <select
                    disabled={
                      submitting ||
                      !selectedProvinceCode ||
                      selectedProvinceCode === "custom" ||
                      loadingWards
                    }
                    value={selectedWardCode !== null ? selectedWardCode : ""}
                    onChange={handleWardSelect}
                    className="w-full bg-[#E9E4DB] rounded-xl px-3 py-2.5 text-xs text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {loadingWards
                        ? "-- Đang tải danh sách Phường/Xã... --"
                        : !selectedProvinceCode
                        ? "-- Vui lòng chọn Tỉnh/Thành trước --"
                        : "-- Chọn Phường / Xã --"}
                    </option>
                    {wards.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.name}
                      </option>
                    ))}
                    {customWard &&
                      !wards.some((w) => w.name.toLowerCase() === customWard.toLowerCase()) && (
                        <option value="custom">{customWard} (Hiện tại)</option>
                      )}
                  </select>
                  {fieldErrors.ward && (
                    <p className="text-[11px] text-[#A05A4A] pl-1 font-medium">
                      {fieldErrors.ward}
                    </p>
                  )}
                </div>
              </div>

              {/* Quận / Huyện (Optional - hỗ trợ địa chỉ 3 cấp legacy) */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A7369] pl-1 flex items-center justify-between">
                  <span>Quận / Huyện</span>
                  <span className="text-[9px] font-normal text-[#A39B8F] lowercase">
                    (tùy chọn - dành cho địa chỉ cũ 3 cấp)
                  </span>
                </label>
                <input
                  type="text"
                  disabled={submitting}
                  placeholder="Ví dụ: Cầu Giấy, Quận 1 (có thể bỏ trống)"
                  value={formData.district || ""}
                  onChange={(e) => handleFieldChange("district", e.target.value)}
                  className="w-full bg-[#E9E4DB] rounded-xl px-3.5 py-2.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] placeholder:text-[#A39B8F]"
                />
                {fieldErrors.district && (
                  <p className="text-[11px] text-[#A05A4A] pl-1 font-medium">
                    {fieldErrors.district}
                  </p>
                )}
              </div>

              {/* Địa chỉ chi tiết */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A7369] pl-1">
                  Địa chỉ chi tiết (số nhà, tên đường, tòa nhà...)
                </label>
                <input
                  type="text"
                  disabled={submitting}
                  placeholder="Ví dụ: 123 Đường Láng, Tòa nhà A"
                  value={formData.detailAddress}
                  onChange={(e) => handleFieldChange("detailAddress", e.target.value)}
                  className="w-full bg-[#E9E4DB] rounded-xl px-3.5 py-2.5 text-sm text-[#332E29] outline-none border border-transparent focus:border-[#849CA9] transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.15)] placeholder:text-[#A39B8F]"
                />
                {fieldErrors.detailAddress && (
                  <p className="text-[11px] text-[#A05A4A] pl-1 font-medium">
                    {fieldErrors.detailAddress}
                  </p>
                )}
              </div>

              {/* Đặt làm mặc định */}
              <label className="flex items-center gap-2.5 cursor-pointer pt-1 text-xs text-[#5C554B] select-none">
                <input
                  type="checkbox"
                  disabled={submitting}
                  checked={formData.isDefault}
                  onChange={(e) => handleFieldChange("isDefault", e.target.checked)}
                  className="w-4 h-4 rounded text-[#849CA9] accent-[#849CA9] cursor-pointer"
                />
                <span>Đặt làm địa chỉ nhận hàng mặc định</span>
              </label>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#DED9D0]/60">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCloseModal}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#7A7369] hover:bg-[#DED9D0]/50 transition-all disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-[#849CA9] hover:bg-[#70A1B7] text-white text-xs font-bold uppercase tracking-wider shadow-md transition-all disabled:opacity-50"
                >
                  {submitting ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm địa chỉ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
