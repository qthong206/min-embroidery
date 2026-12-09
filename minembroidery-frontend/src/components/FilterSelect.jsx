import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function FilterSelect({ label, value, options, onChange }) {
    const id = useId();
    const buttonRef = useRef(null);
    const panelRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [position, setPosition] = useState({});
    const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));

    const measurePanel = useCallback(() => {
        const rect = buttonRef.current.getBoundingClientRect();
        const width = Math.min(Math.max(rect.width, 200), window.innerWidth - 16);
        const availableBelow = window.innerHeight - rect.bottom - 16;
        const above = availableBelow < Math.min(options.length * 40 + 16, 160) && rect.top > availableBelow;
        setPosition({
            position: "fixed", width,
            left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
            ...(above ? { bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }),
            maxHeight: Math.max(80, (above ? rect.top - 16 : availableBelow)),
        });
    }, [options.length]);

    const show = (index = selectedIndex) => {
        measurePanel();
        setActiveIndex(index);
        setOpen(true);
    };
    const close = (restoreFocus = false) => {
        setOpen(false);
        if (restoreFocus) buttonRef.current?.focus({ preventScroll: true });
    };
    const select = (index) => {
        onChange(options[index].value);
        close(true);
    };

    useEffect(() => {
        if (!open) return;
        panelRef.current?.focus({ preventScroll: true });
        const outside = (event) => {
            if (!buttonRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setOpen(false);
        };
        const reposition = () => measurePanel();
        document.addEventListener("pointerdown", outside);
        window.addEventListener("resize", reposition);
        window.addEventListener("scroll", reposition, true);
        return () => {
            document.removeEventListener("pointerdown", outside);
            window.removeEventListener("resize", reposition);
            window.removeEventListener("scroll", reposition, true);
        };
    }, [open, measurePanel]);

    const handleKeyDown = (event) => {
        if (event.key === "Escape") {
            event.preventDefault();
            close(true);
        } else if (event.key === "Tab") {
            close(true);
        } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
                : ((open ? activeIndex : selectedIndex) + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
            if (open) setActiveIndex(next);
            else show(next);
        } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (open) select(activeIndex);
            else show();
        }
    };

    return (
        <div className="min-w-0 sm:w-48">
            <span id={`${id}-label`} className="mb-1.5 block text-xs font-medium text-[#6F675D]">{label}</span>
            <button
                ref={buttonRef}
                type="button"
                aria-label={label}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? `${id}-listbox` : undefined}
                onClick={() => open ? close() : show()}
                onKeyDown={handleKeyDown}
                className="flex h-11 w-full items-center justify-between gap-2 rounded-full border border-[#D5C9B9] bg-[#F3EFEB]/75 px-4 text-left text-sm text-[#332E29] transition-colors hover:border-[#849CA9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#849CA9] focus-visible:ring-offset-2 motion-reduce:transition-none"
            >
                <span className="truncate">{options[selectedIndex]?.label}</span>
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className={`h-4 w-4 shrink-0 text-[#627F8C] transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}>
                    <path d="m5 7.5 5 5 5-5" />
                </svg>
            </button>
            {open && createPortal(
                <ul
                    ref={panelRef}
                    id={`${id}-listbox`}
                    role="listbox"
                    tabIndex={-1}
                    aria-labelledby={`${id}-label`}
                    aria-activedescendant={`${id}-option-${activeIndex}`}
                    onKeyDown={handleKeyDown}
                    onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== buttonRef.current) close();
                    }}
                    style={position}
                    className="filter-select-panel z-[100] overflow-y-auto rounded-2xl border border-[#D5C9B9] bg-[#F3EFEB] p-1.5 font-sans text-sm text-[#332E29] shadow-[0_8px_24px_rgba(80,70,60,0.12)] outline-none"
                >
                    {options.map((option, index) => (
                        <li
                            key={option.value}
                            id={`${id}-option-${index}`}
                            role="option"
                            aria-selected={option.value === value}
                            onPointerMove={() => setActiveIndex(index)}
                            onClick={() => select(index)}
                            className={`flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-[#E2DACF] ${index === activeIndex ? "bg-[#E2DACF]" : ""} ${option.value === value ? "font-semibold text-[#4F6875]" : ""}`}
                        >
                            <span>{option.label}</span>
                            {option.value === value && <span aria-hidden="true">✓</span>}
                        </li>
                    ))}
                </ul>, document.body,
            )}
        </div>
    );
}
