import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import ChatWidget from "./ChatWidget";

export default function StorefrontLayout() {
  const { pathname } = useLocation();
  return (
    <div className={`${pathname === "/" ? "home-spacing " : ""}min-h-screen bg-[#EBE7E0] text-[#332E29] font-sans antialiased flex flex-col selection:bg-[#70A1B7] selection:text-white`}>
      <Header />
      <div className="flex-grow flex flex-col">
        <Outlet />
      </div>
      <Footer />
      <ChatWidget />
    </div>
  );
}
