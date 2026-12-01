import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Textarea } from "../ui/textarea";
import { Switch } from "../ui/switch";
import { Label } from "../ui/label";
import { Field } from "../site/Field";
import { api, errMsg } from "../../lib/api";

const blank = { title: "", destination: "", tagline: "", description: "", image: "", date: "", boarding_time: "", meeting_point: "", duration: "", price: "", total_seats: "", includes: [], itinerary: [], active: true };

const toForm = (e) => ({
  ...blank, ...e,
  includesText: (e?.includes || []).join("\n"),
  itineraryText: (e?.itinerary || []).map((s) => `${s.time} - ${s.title}`).join("\n"),
});

const fromForm = (f) => ({
  title: f.title, destination: f.destination, tagline: f.tagline, description: f.description, image: f.image,
  date: f.date, boarding_time: f.boarding_time, meeting_point: f.meeting_point, duration: f.duration,
  price: Number(String(f.price).replace(",", ".")), total_seats: Number(f.total_seats), active: f.active,
  includes: f.includesText.split("\n").map((s) => s.trim()).filter(Boolean),
  itinerary: f.itineraryText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [time, ...rest] = l.split(" - ");
    return rest.length ? { time: time.trim(), title: rest.join(" - ").trim() } : { time: "", title: l };
  }),
});

const area = "mt-2 rounded-xl border-white/15 bg-[#050D1A]/60 text-[var(--cream)] focus-visible:ring-[#D4AF37]";

export const ExcursionForm = ({ open, onOpenChange, initial, onSaved }) => {
  const [f, setF] = useState(toForm(blank));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setF(toForm(initial || blank));
  }, [open, initial]);

  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = fromForm(f);
      if (initial?.id) await api.put(`/admin/excursions/${initial.id}`, body);
      else await api.post("/admin/excursions", body);
      toast.success("Excursão salva");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err));
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-lenis-prevent className="max-h-[90vh] max-w-2xl overflow-y-auto border-[#D4AF37]/25 bg-[#0A1628]" data-testid="excursion-form-dialog">
        <DialogHeader><DialogTitle className="font-display text-3xl text-[var(--cream)]">{initial?.id ? "Editar excursão" : "Nova excursão"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Título" testid="form-title" value={f.title} onChange={set("title")} required />
          <Field label="Destino" testid="form-destination" value={f.destination} onChange={set("destination")} required />
          <Field className="sm:col-span-2" label="Frase curta" testid="form-tagline" value={f.tagline} onChange={set("tagline")} />
          <Field className="sm:col-span-2" label="URL da foto" testid="form-image" value={f.image} onChange={set("image")} placeholder="https://..." />
          <Field label="Data de saída" type="date" testid="form-date" value={f.date} onChange={set("date")} required />
          <Field label="Horário de embarque" testid="form-boarding" value={f.boarding_time} onChange={set("boarding_time")} placeholder="05:00" />
          <Field label="Ponto de encontro" testid="form-meeting" value={f.meeting_point} onChange={set("meeting_point")} />
          <Field label="Duração" testid="form-duration" value={f.duration} onChange={set("duration")} placeholder="1 dia" />
          <Field label="Preço por pessoa (R$)" inputMode="decimal" testid="form-price" value={f.price} onChange={set("price")} required />
          <Field label="Total de vagas" type="number" min="1" testid="form-seats" value={f.total_seats} onChange={set("total_seats")} required />
          <div className="sm:col-span-2">
            <Label className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">Descrição</Label>
            <Textarea data-testid="form-description" className={area} rows={3} value={f.description} onChange={set("description")} />
          </div>
          <div>
            <Label className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">Incluso (um por linha)</Label>
            <Textarea data-testid="form-includes" className={area} rows={5} value={f.includesText} onChange={set("includesText")} />
          </div>
          <div>
            <Label className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">Roteiro (hora - atividade)</Label>
            <Textarea data-testid="form-itinerary" className={area} rows={5} value={f.itineraryText} onChange={set("itineraryText")} placeholder="05:00 - Embarque" />
          </div>
          <label className="flex items-center gap-3 text-sm text-slate-200 sm:col-span-2">
            <Switch data-testid="form-active" checked={f.active} onCheckedChange={(v) => setF((c) => ({ ...c, active: v }))} /> Visível no site
          </label>
          <button type="submit" disabled={saving} data-testid="form-save-button" className="flex items-center justify-center gap-2 rounded-full bg-[#D4AF37] py-3.5 font-semibold text-[#050D1A] hover:bg-[#F3E5AB] disabled:opacity-60 sm:col-span-2">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
};
