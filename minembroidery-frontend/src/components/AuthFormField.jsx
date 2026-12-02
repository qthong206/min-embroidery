export default function AuthFormField({ name, label, error, ...input }) {
  return (
    <div className="space-y-1.5 text-left">
      {label && (
        <label
          htmlFor={name}
          className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A7369] pl-1"
        >
          {label}
        </label>
      )}
      <input
        id={name}
        name={name}
        {...input}
        className={`w-full bg-[#E9E4DB] rounded-2xl px-4 py-3 text-sm text-[#332E29] outline-none transition-all shadow-[inset_2px_2px_5px_rgba(135,125,110,0.18),inset_-1px_-1px_3px_rgba(255,255,255,0.7)] placeholder:text-[#C4BDB5] focus:bg-[#FDFCFB] focus:shadow-[inset_1px_1px_3px_rgba(135,125,110,0.15),0_0_0_2px_rgba(132,156,169,0.3)] border ${
          error
            ? "border-[#D48A7A]/80 focus:border-[#D48A7A]"
            : "border-transparent focus:border-[#849CA9]"
        } disabled:opacity-50 disabled:cursor-not-allowed`}
        aria-invalid={!!error}
        aria-describedby={error ? `${name}-error` : undefined}
      />
      {error && (
        <p id={`${name}-error`} className="text-[#D48A7A] text-xs pl-1 font-medium" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
