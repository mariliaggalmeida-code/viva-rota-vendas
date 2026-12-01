import { useState } from "react";
import { Archive, Pencil, Plus, Share2, Tag } from "lucide-react";
import { toast } from "sonner";
import { CouponForm } from "./CouponForm";
import { ShareCoupon } from "./ShareCoupon";
import { api, brl, errMsg, fmtDate } from "../../lib/api";

export const CouponList = ({ coupons, excursions = [], onChange }) => {
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState(null);

  const archive = async (c) => {
    if (!window.confirm(`Desativar o cupom ${c.code}?`)) return;
    try {
      await api.delete(`/admin/coupons/${c.id}`);
      toast.success("Cupom desativado");
      onChange();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <div>
      <button onClick={() => { setEditing(null); setOpen(true); }} data-testid="admin-create-coupon-button" className="mb-5 flex items-center gap-2 rounded-full bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#050D1A] hover:bg-[#F3E5AB]">
        <Plus className="h-4 w-4" /> Novo cupom
      </button>
      {coupons.length === 0 && <p className="text-sm text-slate-400" data-testid="coupons-empty">Nenhum cupom criado ainda.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {coupons.map((c) => (
          <div key={c.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0A1628] p-5" data-testid={`admin-coupon-${c.code}`}>
            <div>
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 font-mono text-lg text-[#D4AF37]"><Tag className="h-4 w-4" /> {c.code}</p>
                <span className={`rounded-full px-2.5 py-1 text-xs ${c.active ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-slate-400"}`}>{c.active ? "Ativo" : "Inativo"}</span>
              </div>
              <p className="mt-2 font-display text-3xl text-[var(--cream)]">{c.kind === "percent" ? `${c.value}% off` : `${brl(c.value)} off`}</p>
              <p className="mt-1 text-sm text-slate-300">
                A partir de {c.min_qty} passageiro(s) · {c.used_count}{c.max_uses ? `/${c.max_uses}` : ""} usos{c.expires_at ? ` · até ${fmtDate(c.expires_at)}` : ""}
              </p>
              {c.description && <p className="mt-1 text-xs text-slate-400">{c.description}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {c.active && (
                <button onClick={() => setSharing(c)} data-testid={`admin-coupon-share-${c.code}`} className="flex items-center gap-1.5 rounded-full bg-[#25D366]/15 px-4 py-2 text-sm text-[#4ade80] hover:bg-[#25D366]/25"><Share2 className="h-3.5 w-3.5" /> Link WhatsApp</button>
              )}
              <button onClick={() => { setEditing(c); setOpen(true); }} data-testid={`admin-coupon-edit-${c.code}`} className="flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm hover:border-[#D4AF37]"><Pencil className="h-3.5 w-3.5" /> Editar</button>
              <button onClick={() => archive(c)} data-testid={`admin-coupon-archive-${c.code}`} className="flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm text-rose-300 hover:border-rose-400"><Archive className="h-3.5 w-3.5" /> Desativar</button>
            </div>
          </div>
        ))}
      </div>
      <CouponForm open={open} onOpenChange={setOpen} initial={editing} onSaved={onChange} />
      <ShareCoupon coupon={sharing} excursions={excursions.filter((e) => e.active)} onOpenChange={(v) => !v && setSharing(null)} />
    </div>
  );
};
