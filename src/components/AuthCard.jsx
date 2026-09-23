export default function AuthCard({ title, subtitle, children, showBrand = true }) {
  return (
    <div className="w-full max-w-md animate-fadeIn">
      {/* Outer arched frame */}
      <div className="w-full bg-gradient-to-br from-[#E2DACF] via-[#F3EFEB] to-[#D5C9B9] rounded-t-[8rem] rounded-b-[3.5rem] p-[14px] sm:p-[16px] shadow-[12px_16px_45px_rgba(135,125,110,0.22),_-8px_-8px_24px_rgba(255,255,255,0.85),_inset_2px_2px_3px_rgba(255,255,255,0.9),_inset_-2px_-2px_3px_rgba(100,90,80,0.15)]">
        {/* Inner alcove */}
        <div className={`w-full bg-[#ECE8E1] rounded-t-[7.2rem] rounded-b-[2.8rem] px-6 sm:px-8 pb-10 shadow-[inset_25px_25px_45px_rgba(125,115,100,0.4),_inset_-4px_-4px_15px_rgba(255,255,255,0.95)] ${showBrand ? "pt-12" : "pt-14 sm:pt-16"}`}>
          {showBrand && (
            <>
              {/* Decorative brand header */}
              <div className="text-center mb-6">
                <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-[0.22em] text-[#332E29]">
                  MIN<span className="text-[#849CA9]">.</span>EMBROIDERY
                </h1>
                <p className="text-[10px] tracking-[0.22em] uppercase text-[#A39B8F] mt-1.5 font-mono">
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
