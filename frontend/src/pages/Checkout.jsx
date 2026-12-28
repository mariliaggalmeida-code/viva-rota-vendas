import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CreditCard, Loader2, MessageCircle, Minus, Plus, ShieldCheck, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { Header } from "../components/site/Header";
import { Field } from "../components/site/Field";
import { Reveal, Eyebrow } from "../components/site/Motion";
import { api, brl, errMsg, fmtDate, maskCPF, maskPhone, validCPF, validEmail, validPhone } from "../lib/api";
import { LEGAL_VERSION, LegalModal } from "../components/site/Legal";

const empty = () => ({ name: "", cpf: "", phone: "", email: "" });

const validate = (whatsapp, pax) => {
  const errs = {};
  if (!validPhone(whatsapp)) errs.whatsapp = "Informe um WhatsApp válido com DDD";
  pax.forEach((p, i) => {
    if (p.name.trim().split(/\s+/).length < 2) errs[`${i}.name`] = "Nome completo";
    if (!validCPF(p.cpf)) errs[`${i}.cpf`] = "CPF inválido";
    if (!validPhone(p.phone)) errs[`${i}.phone`] = "Telefone com DDD";
    if (!validEmail(p.email)) errs[`${i}.email`] = "E-mail inválido";
  });
  return errs;
};

const PassengerForm = ({ i, p, errs, onChange }) => (
  <div className="rounded-[24px] border border-white/25 bg-[#0D1E38]/95 p-6 shadow-lg">
    <p className="mb-5 font-display text-2xl text-[var(--cream)]">
      Passageiro <span className="gold-text">{String(i + 1).padStart(2, "0")}</span>
      {i === 0 && <span className="ml-3 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-300">responsável</span>}
    </p>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field className="sm:col-span-2" label="Nome completo" value={p.name} error={errs[`${i}.name`]} onChange={(e) => onChange(i, "name", e.target.value)} placeholder="Como no documento" />
      <Field label="CPF" inputMode="numeric" value={p.cpf} error={errs[`${i}.cpf`]} onChange={(e) => onChange(i, "cpf", maskCPF(e.target.value))} placeholder="000.000.000-00" />
      <Field label="Telefone" inputMode="tel" value={p.phone} error={errs[`${i}.phone`]} onChange={(e) => onChange(i, "phone", maskPhone(e.target.value))} placeholder="(19) 99999-9999" />
      <Field className="sm:col-span-2" label="E-mail" type="email" value={p.email} error={errs[`${i}.email`]} onChange={(e) => onChange(i, "email", e.target.value)} placeholder="nome@email.com" />
    </div>
  </div>
);

const CouponBox = ({ excId, qty, coupon, setCoupon, initialCode }) => {
  const [code, setCode] = useState(initialCode || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const check = async (c) => {
    setBusy(true); setError("");
    try { const { data } = await api.post("/coupons/validate", { code: c, excursion_id: excId, quantity: qty }); setCoupon(data); }
    catch (e) { setCoupon(null); setError(errMsg(e)); }
    setBusy(false);
  };
  useEffect(() => { const c = coupon?.code || code.trim(); if (c && (coupon || error || initialCode)) check(c); }, [qty]);
  if (coupon) return (
    <div className="mt-5 flex items-center justify-between rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm">
      <span className="flex items-center gap-2 text-emerald-200"><Tag className="h-4 w-4" /> {coupon.code}</span>
      <button type="button" onClick={() => setCoupon(null)} className="text-slate-300 hover:text-white"><X className="h-4 w-4" /></button>
    </div>
  );
  return (
    <div className="mt-5">
      <div className="flex gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Cupom de desconto" className="h-11 min-w-0 flex-1 rounded-xl border border-white/30 bg-[#132644] px-4 font-mono text-sm uppercase text-white placeholder:normal-case placeholder:text-slate-300/75 outline-none focus:border-[#D4AF37]" />
        <button type="button" disabled={!code.trim() || busy} onClick={() => check(code.trim())} className="h-11 rounded-xl border border-[#D4AF37]/50 px-4 text-sm text-[#D4AF37] hover:bg-[#D4AF37]/10 disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aplicar"}</button>
      </div>
      {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
    </div>
  );
};
export default function Checkout() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const [exc, setExc] = useState(null);
  const [qty, setQty] = useState(Math.max(1, Number(sp.get("qtd")) || 1));
  const [pax, setPax] = useState(() => Array.from({ length: Math.max(1, Number(sp.get("qtd")) || 1) }, empty));
  const [whatsapp, setWhatsapp] = useState("");
  const [coupon, setCoupon] = useState(null);
  const [errs, setErrs] = useState({});
  const [sending, setSending] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [legalModal, setLegalModal] = useState(null);

  useEffect(() => { api.get(`/excursions/${id}`).then((r) => setExc(r.data)).catch(() => navigate("/")); }, [id, navigate]);
  useEffect(() => { setPax((cur) => (cur.length === qty ? cur : Array.from({ length: qty }, (_, i) => cur[i] || empty()))); }, [qty]);

  const max = Math.min(exc?.seats_left ?? 1, 20);
  const subtotal = useMemo(() => (exc?.price || 0) * qty, [exc, qty]);
  const discount = coupon?.discount ?? 0;
  const total = subtotal - discount;
  const change = (i, k, v) => setPax((cur) => cur.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const submit = async (e) => {
    e.preventDefault();
    const v = validate(whatsapp, pax);
    setErrs(v);
    if (Object.keys(v).length) { toast.error("Confira os campos destacados"); return; }
    if (!legalAccepted) {
      toast.error("É necessário aceitar os Termos de Uso e a Política de Privacidade");
      return;
    }
    setSending(true);
    try {
      const legalAcceptedAt = new Date().toISOString();
      const { data } = await api.post("/orders", {
        excursion_id: id,
        quantity: qty,
        whatsapp,
        passengers: pax,
        coupon: coupon?.code || null,
        legal_acceptance: true,
        legal_version: LEGAL_VERSION,
        legal_accepted_at: legalAcceptedAt,
      });
      if (data.redirect_url && /^https:\/\//.test(data.redirect_url)) window.location.href = data.redirect_url;
      else navigate(`/pagamento/pix/${data.order_id}`);
    } catch (err) { toast.error(errMsg(err)); setSending(false); }
  };

  if (!exc) return <main className="min-h-screen"><Header /></main>;

  return (
    <main className="min-h-screen pb-24">
      <Header />
      <form onSubmit={submit} className="mx-auto grid max-w-[1300px] gap-12 px-5 pt-32 sm:px-10 lg:grid-cols-[1fr_380px]">
        <div className="space-y-10">
          <Reveal>
            <Link to={`/excursao/${id}`} className="flex w-fit items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-slate-300 hover:text-[#D4AF37]"><ArrowLeft className="h-4 w-4" /> Voltar</Link>
            <h1 className="mt-6 font-display text-5xl leading-[0.95] text-[var(--cream)] sm:text-6xl">Finalizar <em className="gold-text">compra</em></h1>
          </Reveal>
          <Reveal className="rounded-[28px] border border-[#D4AF37]/40 bg-gradient-to-br from-[#D4AF37]/15 to-[#0D1E38]/95 p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white"><MessageCircle className="h-6 w-6" /></span>
              <div>
                <p className="font-display text-3xl text-[var(--cream)]">WhatsApp para receber as passagens</p>
                <p className="mt-1 text-sm text-slate-200">As passagens e instruções de embarque serão enviadas para este número. Confira com atenção.</p>
              </div>
            </div>
            <Field className="mt-6" label="WhatsApp (DDD + número) *" inputMode="tel" value={whatsapp} error={errs.whatsapp} onChange={(e) => setWhatsapp(maskPhone(e.target.value))} placeholder="(19) 99999-9999" />
          </Reveal>
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <Eyebrow>Passageiros</Eyebrow>
              <div className="flex items-center gap-3 rounded-full border border-white/25 bg-[#132644] p-1">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Minus className="h-4 w-4" /></button>
                <span className="w-6 text-center font-mono text-white">{qty}</span>
                <button type="button" onClick={() => setQty((q) => Math.min(max, q + 1))} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            {pax.map((p, i) => <PassengerForm key={i} i={i} p={p} errs={errs} onChange={change} />)}
          </div>
          <div className="space-y-4">
            <Eyebrow>Forma de pagamento</Eyebrow>
            <div className="flex items-start gap-4 rounded-[20px] border border-[#D4AF37] bg-[#D4AF37]/10 p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] text-[#050D1A]"><CreditCard className="h-5 w-5" /></span>
              <span>
                <span className="block font-semibold text-[var(--cream)]">Pix, Cartão de Crédito ou Débito (InfinitePay)</span>
                <span className="mt-1 block text-sm text-slate-300">Você será direcionado para o ambiente seguro da InfinitePay para escolher como pagar.</span>
              </span>
            </div>
          </div>
        </div>
        <aside className="lg:pt-24">
          <div className="rounded-[28px] border border-white/20 bg-[#0A1628] p-7 lg:sticky lg:top-28">
            <img src={exc.image} alt={exc.title} className="h-40 w-full rounded-2xl object-cover" />
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">{fmtDate(exc.date)} · {exc.boarding_time}</p>
            <p className="mt-2 font-display text-3xl text-[var(--cream)]">{exc.title}</p>
            <div className="mt-6 space-y-2 border-t border-white/10 pt-5 text-sm text-slate-300">
              <div className="flex justify-between"><span>{qty} × {brl(exc.price)}</span><span>{brl(subtotal)}</span></div>
              {discount > 0 && <div className="flex justify-between text-emerald-300"><span>Desconto ({coupon.code})</span><span>− {brl(discount)}</span></div>}
            </div>
            <CouponBox excId={id} qty={qty} coupon={coupon} setCoupon={setCoupon} initialCode={sp.get("cupom") || ""} />
            <label className="mt-5 flex items-start gap-3 rounded-2xl border border-white/15 p-4 text-xs leading-relaxed text-slate-300">
              <input
                type="checkbox"
                checked={legalAccepted}
                onChange={(event) => setLegalAccepted(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#D4AF37]"
                data-testid="checkout-legal-checkbox"
              />
              <span>
                Li e aceito integralmente os{" "}
                <button type="button" onClick={() => setLegalModal("terms")} className="text-[#D4AF37] underline">Termos de Uso e Contrato de Prestação de Serviços Turísticos</button>{" "}
                e a{" "}
                <button type="button" onClick={() => setLegalModal("privacy")} className="text-[#D4AF37] underline">Política de Privacidade (LGPD)</button>.
              </span>
            </label>
            <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-4">
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-slate-400">Total</span>

              <span className="font-display text-4xl text-[#D4AF37]">{brl(total)}</span>
            </div>
            <button type="submit" disabled={sending || !legalAccepted} className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-[#D4AF37] py-4 font-semibold text-[#050D1A] transition-colors hover:bg-[#F3E5AB] disabled:cursor-not-allowed disabled:opacity-60">
              {sending && <Loader2 className="h-4 w-4 animate-spin" />} Ir para pagamento
            </button>
            <p className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-400"><ShieldCheck className="h-4 w-4 text-[#D4AF37]" /> Pagamento seguro via InfinitePay</p>
          </div>
        </aside>
      </form>
      {legalModal && <LegalModal type={legalModal} onClose={() => setLegalModal(null)} />}
    </main>
  );
}
