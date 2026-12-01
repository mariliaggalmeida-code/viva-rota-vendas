import { motion } from "framer-motion";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { brl, fmtDate, fmtWhats } from "../../lib/api";

export const Confirmed = ({ order }) => (
  <motion.div
    initial={{ opacity: 0, y: 30, rotateX: 20 }}
    animate={{ opacity: 1, y: 0, rotateX: 0 }}
    transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
    className="mx-auto w-full max-w-xl overflow-hidden rounded-[32px] border border-[#D4AF37]/40 bg-[#0A1628]"
    data-testid="payment-confirmed"
  >
    <div className="bg-[#D4AF37] px-8 py-6 text-[#050D1A]">
      <CheckCircle2 className="h-8 w-8" />
      <p className="mt-3 font-display text-4xl leading-none">Pagamento confirmado!</p>
      <p className="mt-2 text-sm">Pedido {order?.code}</p>
    </div>
    <div className="space-y-5 p-8">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">{fmtDate(order?.excursion_date)}</p>
        <p className="mt-1 font-display text-3xl text-[var(--cream)]">{order?.excursion_title}</p>
        <p className="mt-1 text-sm text-slate-300">{order?.quantity} passagem(ns) · {brl(order?.amount)}{order?.coupon_code ? ` · cupom ${order.coupon_code}` : ""}</p>
      </div>
      <ul className="space-y-1 border-y border-dashed border-[#D4AF37]/30 py-4 text-sm text-slate-200">
        {(order?.passenger_names || []).map((n) => <li key={n}>{n}</li>)}
      </ul>
      <div className="flex items-start gap-3 rounded-2xl bg-[#25D366]/10 p-4">
        <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#25D366]" />
        <p className="text-sm text-slate-200" data-testid="confirmed-whatsapp">
          Suas passagens serão enviadas no WhatsApp <strong className="text-[var(--cream)]">{fmtWhats(order?.whatsapp)}</strong>.
        </p>
      </div>
      <Link to="/" data-testid="confirmed-home-link" className="block rounded-full border border-white/20 py-3 text-center text-[var(--cream)] transition-colors hover:border-[#D4AF37]">
        Voltar ao início
      </Link>
    </div>
  </motion.div>
);
