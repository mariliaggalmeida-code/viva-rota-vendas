import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Clock, MapPin, Minus, Plus, CalendarDays, Hourglass, Tag } from "lucide-react";
import { Header } from "../components/site/Header";
import { Footer } from "../components/site/Footer";
import { MaskLines, Reveal, Eyebrow } from "../components/site/Motion";
import { api, brl, fmtDate } from "../lib/api";

const Spec = ({ icon: Icon, label, value, testid }) => (
  <div className="border-t border-[#D4AF37]/20 pt-4" data-testid={testid}>
    <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-slate-400 sm:text-sm"><Icon className="h-4 w-4 text-[#D4AF37]" />{label}</p>
    <p className="mt-2 font-display text-3xl text-[var(--cream)] sm:text-4xl">{value || "—"}</p>
  </div>
);

const BookingBox = ({ exc, cupom }) => {
  const navigate = useNavigate();
  const left = exc?.seats_left ?? 0;
  const [qty, setQty] = useState(1);
  const max = Math.min(left, 20);

  return (
    <div className="rounded-[28px] border border-[#D4AF37]/25 bg-[#0A1628] p-7 lg:sticky lg:top-28" data-testid="booking-box">
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-[#D4AF37]">Passagem por pessoa</p>
      <p className="mt-2 font-display text-5xl text-[var(--cream)]" data-testid="booking-unit-price">{brl(exc.price)}</p>
      <p className="mt-2 text-sm text-slate-300" data-testid="booking-seats-left">{left > 0 ? `${left} vagas restantes` : "Excursão esgotada"}</p>
      {cupom && (
        <p className="mt-5 flex items-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200" data-testid="booking-coupon-banner">
          <Tag className="h-4 w-4 shrink-0" /><span>Cupom <strong className="font-mono">{cupom}</strong> será aplicado no checkout</span>
        </p>
      )}
      <div className="mt-7 flex items-center justify-between rounded-full border border-white/15 p-1.5">
        <button data-testid="booking-qty-minus" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-white/10" aria-label="Diminuir"><Minus className="h-4 w-4" /></button>
        <span className="font-mono text-lg" data-testid="booking-qty-value">{qty} {qty > 1 ? "passageiros" : "passageiro"}</span>
        <button data-testid="booking-qty-plus" onClick={() => setQty((q) => Math.min(max || 1, q + 1))} className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-white/10" aria-label="Aumentar"><Plus className="h-4 w-4" /></button>
      </div>
      <div className="mt-6 flex items-end justify-between border-t border-white/10 pt-5">
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-slate-400">Total</span>
        <span className="font-display text-3xl text-[#D4AF37]" data-testid="booking-total">{brl(exc.price * qty)}</span>
      </div>
      <button
        data-testid="excursion-book-button"
        disabled={left === 0}
        onClick={() => navigate(`/checkout/${exc.id}?qtd=${qty}${cupom ? `&cupom=${encodeURIComponent(cupom)}` : ""}`)}
        className="mt-6 w-full rounded-full bg-[#D4AF37] py-4 font-semibold text-[#050D1A] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-[#F3E5AB] disabled:cursor-not-allowed disabled:opacity-40"
      >
        Comprar passagens
      </button>
      <p className="mt-4 text-center text-xs text-slate-400">Pagamento somente via Pix com QR code · Aceita cupom de desconto</p>
    </div>
  );
};

export default function Excursion() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const cupom = (sp.get("cupom") || "").toUpperCase();
  const [exc, setExc] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.get(`/excursions/${id}`).then((r) => setExc(r.data)).catch(() => setError(true));
  }, [id]);

  if (error) return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center" data-testid="excursion-not-found">
      <Header />
      <p className="font-display text-5xl text-[var(--cream)]">Excursão não encontrada</p>
      <Link to="/" className="font-mono text-sm uppercase tracking-[0.2em] text-[#D4AF37]">Voltar ao início</Link>
    </main>
  );
  if (!exc) return <main className="min-h-screen"><Header /></main>;

  return (
    <main data-testid="excursion-page">
      <Header />
      <section className="relative h-[82svh] min-h-[560px] overflow-hidden">
        <motion.img
          src={exc.image}
          alt={exc.title}
          initial={{ scale: 1.25, opacity: 0.4 }}
          animate={{ scale: 1.05, opacity: 1 }}
          transition={{ duration: 2, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050D1A] via-[#050D1A]/40 to-[#050D1A]/60" />
        <div className="relative mx-auto flex h-full max-w-[1400px] flex-col justify-end px-5 pb-14 sm:px-10">
          <Link to="/" data-testid="excursion-back-link" className="mb-auto mt-28 flex w-fit items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-slate-200 transition-colors hover:text-[#D4AF37]">
            <ArrowLeft className="h-4 w-4" /> Todas as excursões
          </Link>
          {exc.destination !== exc.title && <Eyebrow>{exc.destination}</Eyebrow>}
          <MaskLines lines={[exc.title]} className="mt-4 font-display text-6xl font-medium leading-[0.9] text-[var(--cream)] sm:text-7xl lg:text-[7.5rem]" />
          {exc.tagline && <p className="mt-5 max-w-xl text-lg text-slate-200">{exc.tagline}</p>}
        </div>
      </section>

      <section className="mx-auto grid max-w-[1400px] gap-14 px-5 py-20 sm:px-10 lg:grid-cols-[1fr_400px]">
        <div>
          <Reveal className="grid grid-cols-2 gap-x-8 gap-y-8 md:grid-cols-4">
            <Spec icon={CalendarDays} label="Saída" value={fmtDate(exc.date)} testid="spec-date" />
            <Spec icon={Clock} label="Embarque" value={exc.boarding_time} testid="spec-boarding" />
            <Spec icon={Hourglass} label="Duração" value={exc.duration} testid="spec-duration" />
            <Spec icon={MapPin} label="Encontro" value={exc.meeting_point} testid="spec-meeting" />
          </Reveal>
          {exc.description && (
            <Reveal className="mt-16">
              <p className="font-display text-3xl leading-snug text-[var(--cream)] sm:text-4xl" data-testid="excursion-description">{exc.description}</p>
            </Reveal>
          )}
          {exc.includes?.length > 0 && (
            <Reveal className="mt-16">
              <Eyebrow>O que está incluso</Eyebrow>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2" data-testid="excursion-includes">
                {exc.includes.map((it) => (
                  <li key={it} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 text-slate-200">
                    <Check className="h-4 w-4 shrink-0 text-[#D4AF37]" /> {it}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}
          {exc.itinerary?.length > 0 && (
            <Reveal className="mt-16">
              <Eyebrow>Roteiro</Eyebrow>
              <ol className="relative mt-8 border-l border-[#D4AF37]/30 pl-8" data-testid="excursion-itinerary">
                {exc.itinerary.map((s, i) => (
                  <li key={i} className="relative pb-9 last:pb-0">
                    <span className="absolute -left-[37px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#D4AF37] ring-4 ring-[#050D1A]" />
                    <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#D4AF37]">{s.time}</p>
                    <p className="mt-1 font-display text-2xl text-[var(--cream)]">{s.title}</p>
                  </li>
                ))}
              </ol>
            </Reveal>
          )}
        </div>
        <div><BookingBox exc={exc} cupom={cupom} /></div>
      </section>
      <Footer />
    </main>
  );
}
