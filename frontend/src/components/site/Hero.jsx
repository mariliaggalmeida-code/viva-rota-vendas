import { useRef } from "react";
import { motion, useMotionValue, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { MaskLines } from "./Motion";
import { scrollToId } from "./SmoothScroll";
import { brl, fmtDate } from "../../lib/api";

const HERO_IMG = "https://images.unsplash.com/photo-1544989163-df6cdad98651?crop=entropy&cs=srgb&fm=jpg&q=85&w=2000";

const TiltTicket = ({ next }) => {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [12, -12]), { stiffness: 120, damping: 14 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-14, 14]), { stiffness: 120, damping: 14 });
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const reset = () => { mx.set(0); my.set(0); };

  return (
    <div style={{ perspective: 1000 }} onMouseMove={onMove} onMouseLeave={reset} className="w-full max-w-[340px]">
      <motion.div
        initial={{ opacity: 0, y: 60, rotateX: 30 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.9 }}
        style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
        className="relative rounded-[26px] border border-[#D4AF37]/30 bg-[#050D1A]/70 p-6 shadow-[0_40px_80px_-20px_rgba(0,0,0,.7)] backdrop-blur-xl"
        data-testid="hero-ticket"
      >
        <div style={{ transform: "translateZ(40px)" }}>
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#D4AF37]">Próxima saída</p>
            <svg viewBox="0 0 40 40" className="spin-slow h-9 w-9 text-[#D4AF37]" aria-hidden="true">
              <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth=".8" strokeDasharray="2 3" />
              <path d="M20 4l3 16-3 16-3-16z" fill="currentColor" opacity=".9" />
            </svg>
          </div>
          <p className="mt-4 font-display text-4xl leading-none text-[var(--cream)]">{next?.title || "Em breve"}</p>
          <p className="mt-2 text-sm text-slate-300">{next?.destination || "Novas rotas chegando"}</p>
          <div className="my-5 border-t border-dashed border-[#D4AF37]/40" />
          <div className="grid grid-cols-3 gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">
            <div><p>Data</p><p className="mt-1 text-xs text-[var(--cream)]">{next ? fmtDate(next.date, { day: "2-digit", month: "short" }) : "—"}</p></div>
            <div><p>Vagas</p><p className="mt-1 text-xs text-[var(--cream)]">{next?.seats_left ?? "—"}</p></div>
            <div><p>Valor</p><p className="mt-1 text-xs text-[#D4AF37]">{next ? brl(next.price) : "—"}</p></div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export const Hero = ({ next }) => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const scale = useTransform(scrollYProgress, [0, 1], [1.08, 1.22]);
  const textY = useTransform(scrollYProgress, [0, 1], ["0%", "-30%"]);

  return (
    <section ref={ref} className="relative min-h-[100svh] overflow-hidden" data-testid="hero-section">
      <motion.div
        initial={{ clipPath: "inset(12% 8% 12% 8% round 40px)" }}
        animate={{ clipPath: "inset(0% 0% 0% 0% round 0px)" }}
        transition={{ duration: 1.8, ease: [0.76, 0, 0.24, 1] }}
        className="absolute inset-0"
      >
        <motion.img
          src={HERO_IMG}
          alt="Litoral ao pôr do sol"
          style={{ y, scale }}
          className="h-full w-full object-cover"
          fetchPriority="high"
          decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050D1A]/70 via-[#050D1A]/35 to-[#050D1A]" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050D1A]/80 via-transparent to-transparent" />
      </motion.div>

      <motion.div style={{ y: textY }} className="relative mx-auto flex min-h-[100svh] max-w-[1400px] flex-col justify-end px-5 pb-14 pt-32 sm:px-10">
        <div className="flex flex-col gap-12 lg:flex-row lg:items-end lg:justify-between">
          <MaskLines
            className="font-display text-[13vw] font-medium leading-[0.9] tracking-[-0.02em] text-[var(--cream)] sm:text-7xl lg:text-[7.5rem]"
            lines={["Temporada", "de Viagens", <span key="m"><em className="gold-text pr-2">2027</em></span>]}
          />
          <TiltTicket next={next} />
        </div>
        <div className="mt-12 flex flex-col gap-8 border-t border-white/15 pt-8 md:flex-row md:items-center md:justify-between">
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 1.1 }}
            className="max-w-md text-base leading-relaxed text-slate-200"
          >
            Reserve seu lugar e viva a experiência de viajar bem.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 1.25 }} className="flex flex-wrap gap-3">
            <button
              data-testid="hero-explore-button"
              onClick={() => scrollToId("excursoes")}
              className="group flex items-center gap-3 rounded-full bg-[#D4AF37] px-7 py-4 font-semibold text-[#050D1A] transition-[transform,background-color] duration-300 hover:-translate-y-1 hover:bg-[#F3E5AB]"
            >
              Ver excursões <ArrowDown className="h-4 w-4 transition-transform duration-300 group-hover:translate-y-1" />
            </button>
            <button
              data-testid="hero-how-button"
              onClick={() => scrollToId("como-funciona")}
              className="group flex items-center gap-3 rounded-full border border-white/25 px-7 py-4 text-[var(--cream)] transition-[border-color,background-color] duration-300 hover:border-[#D4AF37] hover:bg-white/5"
            >
              Como funciona <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:rotate-45" />
            </button>
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
};
