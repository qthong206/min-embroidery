import { Link } from "react-router-dom";
import { BotIcon, PackageIcon, RulerIcon, SparklesIcon } from "../../components/CustomerIcon";

const PLACEHOLDER_ICONS = { sizes: RulerIcon, recommendations: SparklesIcon, chatbot: BotIcon };

export default function AdminPlaceholder({ title, description, icon = "sizes" }) {
  const FeatureIcon = PLACEHOLDER_ICONS[icon] || RulerIcon;
  return (
    <div className="p-6 sm:p-10 flex flex-col items-center justify-center min-h-[50vh] text-center animate-fadeIn">
      <div className="max-w-md w-full p-8 rounded-[2.5rem] bg-[#F3EFEB] border border-white/60 shadow-[8px_12px_30px_rgba(135,125,110,0.18)] space-y-4">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#E2DACF] text-[#849CA9] flex items-center justify-center shadow-inner">
          <FeatureIcon size={30} />
        </div>

        <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#332E29]">
          {title}
        </h2>

        {description && (
          <p className="text-sm text-[#7A7369] leading-relaxed">
            {description}
          </p>
        )}

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#849CA9]/15 text-[#4A6F7A] text-[11px] font-semibold">
          <span className="w-2 h-2 rounded-full bg-[#849CA9] animate-pulse" />
          Chức năng đang được phát triển
        </div>

        <p className="text-[11px] text-[#A39B8F] italic">
          Hiện tại phân hệ Quản lý đơn hàng đã hoàn tất và sẵn sàng sử dụng.
        </p>

        <div className="pt-2">
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#849CA9] text-white text-xs font-bold hover:bg-[#708A96] transition-all shadow-md"
          >
            <PackageIcon size={18} /> Đến Quản lý đơn hàng
          </Link>
        </div>
      </div>
    </div>
  );
}
