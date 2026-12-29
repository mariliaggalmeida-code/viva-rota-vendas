import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { brl, fmtDate } from "../../lib/api";

export const ExcursionCard = ({ exc, variant = "small", index = 0 }) => {
  const big = variant === "big";
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
  };
  const left = exc?.seats_left ?? 0;

  return (
    <Link
      to={`/excursao/${exc.id}`}
      onMouseMove={onMove}
      data-testid={`excursion-card-${index}`}
      className="spotlight group relative block h-full min-h-[440px] overflow-hidden rounded-[28px] border border-[#D4AF37]/15 bg-[#0A1628] lg:min-h-0"
    >
      <img
        src={exc.image}
        alt={exc.title}
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.06]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#050D1A] via-[#050D1A]/45 to-[#050D1A]/10" />
      <div className="relative flex h-full flex-col justify-between p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-white/20 bg-[#050D1A]/55 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--cream)] backdrop-blur-md">
            {fmtDate(exc.date)}
          </span>
          <span
            data-testid={`excursion-seats-${index}`}
            className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] backdrop-blur-md ${
              left === 0 ? "bg-rose-500/80 text-white" : left <= 10 ? "bg-[#D4AF37] text-[#050D1A]" : "border border-white/20 bg-[#050D1A]/55 text-[var(--cream)]"
            }`}
          >
            {left === 0 ? "Esgotado" : `${left} vagas`}
          </span>
        </div>
        <div>
          {exc.destination !== exc.title && <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-[#D4AF37]">{exc.destination}</p>}
          <h3 className={`mt-3 font-display font-medium leading-[0.95] text-[var(--cream)] ${big ? "text-5xl sm:text-6xl lg:text-7xl" : "text-4xl"}`}>
            {exc.title}
          </h3>
          {big && exc.tagline && <p className="mt-4 max-w-md text-base text-slate-200">{exc.tagline}</p>}
          <div className="mt-6 flex items-end justify-between gap-4 border-t border-white/15 pt-5">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-300">a partir de</p>
              <p className="font-display text-3xl text-[var(--cream)]" data-testid={`excursion-price-${index}`}>{brl(exc.price)}</p>
            </div>
            <span
              data-testid={`excursion-book-button-${index}`}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#D4AF37] text-[#050D1A] transition-[transform,background-color] duration-500 group-hover:rotate-45 group-hover:bg-[#F3E5AB]"
            >
              <ArrowUpRight className="h-5 w-5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
};
