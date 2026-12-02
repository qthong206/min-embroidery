export default function AuthCard({ title, subtitle, children, showBrand = true }) {
  return (
    <div className="w-full max-w-md animate-fadeIn">
      <div className="w-full rounded-3xl border border-[#D5C9B9]/75 bg-[#F3EFEB]/90 px-6 pb-8 shadow-[0_10px_30px_rgba(135,125,110,0.08)] sm:px-8 sm:pb-10">
        <div className={showBrand ? "pt-9" : "pt-8 sm:pt-10"}>
          {showBrand && (
            <>
              {/* Decorative brand header */}
              <div className="text-center mb-6">
                <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-[0.22em] text-[#332E29]">
                  MIN<span className="text-[#849CA9]">.</span>EMBROIDERY
                </h1>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#A39B8F] mt-1.5">
                  Crafted with Passion
                </p>
              </div>

              {/* Decorative 3 dots */}
              <div className="flex justify-center gap-1.5 mb-6 opacity-40">
                <span className="w-1.5 h-1.5 rounded-full bg-[#849CA9]"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#A39B8F]"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#DED9D0]"></span>
              </div>
            </>
          )}

          {title && (
            <h2 className="text-2xl font-serif text-[#332E29] text-center mb-2 font-semibold">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="text-sm text-[#7A7369] text-center mb-7 leading-relaxed">
              {subtitle}
            </p>
          )}

          {children}
        </div>
      </div>
    </div>
  );
}
