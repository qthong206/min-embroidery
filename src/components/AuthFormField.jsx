export default function AuthFormField({ name, label, error, ...input }) {
  return <div><label htmlFor={name} className="block mb-1">{label}</label>
    <input id={name} name={name} {...input} className="w-full rounded-xl bg-white p-3" aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} />
    {error && <p id={`${name}-error`} className="text-red-700 text-sm" role="alert">{error}</p>}
  </div>;
}
