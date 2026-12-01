import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "./Logo";
import { scrollToId } from "./SmoothScroll";

const links = [
  { id: "excursoes", label: "Excursões" },
  { id: "como-funciona", label: "Como funciona" },
  { id: "excursoes", label: "Próximas saídas" },
];

export const Header = () => {
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const go = (id) => {
    if (pathname !== "/") {
      navigate("/");
      setTimeout(() => scrollToId(id), 350);
    } else scrollToId(id);
  };

  return (
    <motion.header
      data-testid="nav-header"
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-500 ${
        scrolled ? "border-b border-[#D4AF37]/15 bg-[#050D1A]/80 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-20 max-w-[1400px] items-center justify-between px-5 sm:px-10">
        <Link to="/" data-testid="header-home-link"><Logo /></Link>
        <nav className="hidden items-center gap-9 md:flex">
          {links.map((l) => (
            <button
              key={l.id}
              data-testid={`nav-link-${l.id}`}
              onClick={() => go(l.id)}
              className="group relative font-mono text-xs uppercase tracking-[0.2em] text-[var(--ink)]/80 transition-colors hover:text-[#D4AF37]"
            >
              {l.label}
              <span className="absolute -bottom-1 left-0 h-px w-0 bg-[#D4AF37] transition-[width] duration-500 group-hover:w-full" />
            </button>
          ))}
        </nav>
        <button
          data-testid="header-cta-button"
          onClick={() => go("excursoes")}
          className="group flex items-center gap-2 rounded-full bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#050D1A] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-[#F3E5AB]"
        >
          Reservar
          <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:rotate-45" />
        </button>
      </div>
    </motion.header>
  );
};

