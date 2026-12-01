import { useEffect, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Label } from "../ui/label";
import { brl, fmtDate } from "../../lib/api";

export const ShareCoupon = ({ coupon, excursions, onOpenChange }) => {
  const [excId, setExcId] = useState("");

  useEffect(() => {
    if (coupon) setExcId(excursions[0]?.id || "");
  }, [coupon, excursions]);

  const exc = excursions.find((e) => e.id === excId);
  const link = exc && coupon ? `${window.location.origin}/excursao/${exc.id}?cupom=${encodeURIComponent(coupon.code)}` : "";
  const off = coupon ? (coupon.kind === "percent" ? `${coupon.value}% de desconto` : `${brl(coupon.value)} de desconto`) : "";
  const msg = exc && coupon
    ? `Olá! Separei um desconto especial para o seu grupo na excursão *${exc.title}* (${fmtDate(exc.date)}) com a Viva Rota Viagens.\n\nCupom *${coupon.code}*: ${off}${coupon.min_qty > 1 ? ` a partir de ${coupon.min_qty} passageiros` : ""}.\n\nÉ só abrir o link — o cupom já entra aplicado:\n${link}`
    : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  return (
    <Dialog open={!!coupon} onOpenChange={onOpenChange}>
      <DialogContent data-lenis-prevent className="max-w-lg border-[#D4AF37]/25 bg-[#0A1628]" data-testid="share-coupon-dialog">
        <DialogHeader><DialogTitle className="font-display text-3xl text-[var(--cream)]">Enviar cupom {coupon?.code}</DialogTitle></DialogHeader>
        <Label className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">Excursão</Label>
        <select value={excId} onChange={(e) => setExcId(e.target.value)} data-testid="share-coupon-excursion-select" className="h-12 rounded-xl border border-white/15 bg-[#050D1A] px-3 text-[var(--cream)]">
          {excursions.map((e) => <option key={e.id} value={e.id}>{e.title} — {fmtDate(e.date)}</option>)}
        </select>
        <Label className="mt-2 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">Link com cupom aplicado</Label>
        <div className="flex gap-2">
          <input readOnly value={link} data-testid="share-coupon-link" className="h-12 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#050D1A] px-3 font-mono text-xs text-slate-200" />
          <button type="button" onClick={copy} disabled={!link} data-testid="share-coupon-copy-button" className="flex h-12 items-center gap-2 rounded-xl border border-[#D4AF37]/50 px-4 text-sm text-[#D4AF37] hover:bg-[#D4AF37]/10"><Copy className="h-4 w-4" /> Copiar</button>
        </div>
        <a
          href={link ? `https://wa.me/?text=${encodeURIComponent(msg)}` : undefined}
          target="_blank"
          rel="noreferrer"
          data-testid="share-coupon-whatsapp-button"
          className="mt-2 flex items-center justify-center gap-2 rounded-full bg-[#25D366] py-3.5 font-semibold text-[#04210f] transition-opacity hover:opacity-90"
        >
          <MessageCircle className="h-5 w-5" /> Enviar no WhatsApp
        </a>
        <p className="text-xs text-slate-400">O WhatsApp abre com a mensagem pronta; escolha o contato ou grupo para enviar.</p>
      </DialogContent>
    </Dialog>
  );
};
