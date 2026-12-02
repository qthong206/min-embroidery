import { useLayoutEffect, useRef } from "react";

function resizeTextarea(element, minHeight) {
  if (!element) return;
  element.style.height = "auto";
  element.style.height = `${Math.max(minHeight, element.scrollHeight)}px`;
}

export default function AutoGrowTextarea({ value, className = "", minHeight = 88, onInput, ...props }) {
  const textareaRef = useRef(null);

  useLayoutEffect(() => {
    resizeTextarea(textareaRef.current, minHeight);
  }, [value, minHeight]);

  return (
    <textarea
      {...props}
      ref={textareaRef}
      value={value}
      onInput={(event) => {
        resizeTextarea(event.currentTarget, minHeight);
        onInput?.(event);
      }}
      className={`w-full overflow-y-hidden ${className}`}
      style={{ minHeight }}
    />
  );
}
