import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Switch } from "../ui/switch";
import { Label } from "../ui/label";
import { Field } from "../site/Field";
import { api, errMsg } from "../../lib/api";

const blank = { code: "", kind: "percent", value: "", min_qty: 1, max_uses: 0, expires_at: "", description: "", active: true };

export const CouponForm = ({ open, onOpenChange, initial, onSaved }) => {
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setF({ ...blank, ...(initial || {}) });
  }, [open, initial]);

  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    const body = {
      code: f.code, kind: f.kind, value: Number(String(f.value).replace(",", ".")), min_qty: Number(f.min_qty) || 1,
      max_uses: Number(f.max_uses) || 0, expires_at: f.expires_at || "", description: f.description, active: f.active,
    };
    try {
      if (initial?.id) await api.put(`/admin/coupons/${initial.id}`, body);
      else await api.post("/admin/coupons", body);
      toast.success("Cupom salvo");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err));
    }
    setSaving(false);
  };

  const kindBtn = (k, label) => (
    <button type="button" onClick={() => setF((c) => ({ ...c, kind: k }))} data-testid={`coupon-kind-${k}`}
      className={`flex-1 rounded-xl border py-3 text-sm transition-colors ${f.kind === k ? "border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]" : "border-white/15 text-slate-300 hover:border-white/30"}`}>
      {label}
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-lenis-prevent className="max-h-[90vh] max-w-lg overflow-y-auto border-[#D4AF37]/25 bg-[#0A1628]" data-testid="coupon-form-dialog">
        <DialogHeader><DialogTitle className="font-display text-3xl text-[var(--cream)]">{initial?.id ? "Editar cupom" : "Novo cupom"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field className="sm:col-span-2" label="Código" testid="coupon-form-code" value={f.code} onChange={(e) => setF((c) => ({ ...c, code: e.target.value.toUpperCase() }))} placeholder="FAMILIA10" required />
          <div className="sm:col-span-2">
            <Label className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">Tipo de desconto</Label>
            <div className="mt-2 flex gap-2">{kindBtn("percent", "Porcentagem (%)")}{kindBtn("fixed", "Valor fixo (R$)")}</div>
          </div>
          <Field label={f.kind === "percent" ? "Desconto (%)" : "Desconto (R$)"} inputMode="decimal" testid="coupon-form-value" value={f.value} onChange={set("value")} required />
          <Field label="Mínimo de passageiros" type="number" min="1" testid="coupon-form-min-qty" value={f.min_qty} onChange={set("min_qty")} />
          <Field label="Limite de usos (0 = sem limite)" type="number" min="0" testid="coupon-form-max-uses" value={f.max_uses} onChange={set("max_uses")} />
          <Field label="Válido até (opcional)" type="date" testid="coupon-form-expires" value={f.expires_at} onChange={set("expires_at")} />
          <Field className="sm:col-span-2" label="Observação interna" testid="coupon-form-description" value={f.description} onChange={set("description")} placeholder="Ex.: grupos a partir de 5 pessoas" />
          <label className="flex items-center gap-3 text-sm text-slate-200 sm:col-span-2">
            <Switch data-testid="coupon-form-active" checked={f.active} onCheckedChange={(v) => setF((c) => ({ ...c, active: v }))} /> Cupom ativo
          </label>
          <button type="submit" disabled={saving} data-testid="coupon-form-save-button" className="flex items-center justify-center gap-2 rounded-full bg-[#D4AF37] py-3.5 font-semibold text-[#050D1A] hover:bg-[#F3E5AB] disabled:opacity-60 sm:col-span-2">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salvar cupom
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
};
