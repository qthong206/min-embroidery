import { useEffect } from "react";
import { createPortal } from "react-dom";

const panelBaseClass =
  "relative w-full rounded-[2.5rem] border border-white/80 bg-[#F3EFEB] " +
  "shadow-[12px_16px_45px_rgba(90,80,70,0.22),_-6px_-6px_18px_rgba(255,255,255,0.82)]";

export function AdminModalCloseButton({ onClick, disabled = false, label = "Đóng" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/70 text-lg font-bold text-[#7A7369] shadow-sm transition-colors hover:bg-white hover:text-[#332E29] disabled:cursor-not-allowed disabled:opacity-50"
    >
      ×
    </button>
  );
}

export default function AdminModal({
  children,
  onClose,
  closeOnBackdrop = true,
  panelClassName = "",
  ariaLabel,
  ariaLabelledby,
  role = "dialog",
}) {
  useEffect(() => {
    const scrollContainer = document.querySelector("[data-admin-scroll-container]");
    if (!scrollContainer) return undefined;

    const previousOverflow = scrollContainer.style.overflow;
    scrollContainer.style.overflow = "hidden";

    return () => {
      scrollContainer.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!closeOnBackdrop || !onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [closeOnBackdrop, onClose]);

  const modal = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-white/40 p-3 backdrop-blur-[3px] sm:p-6"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
      }}
      role="presentation"
      data-admin-modal-backdrop
    >
      <div
        className={`${panelBaseClass} ${panelClassName}`}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
      >
        {children}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
