import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Pencil, Plus, Minus, Archive, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Logo } from "../components/site/Logo";
import { ExcursionForm } from "../components/admin/ExcursionForm";
import { OrdersTable } from "../components/admin/OrdersTable";
import { CouponList } from "../components/admin/CouponList";
import { api, brl, errMsg, fmtDate } from "../lib/api";

const Stat = ({ label, value, testid }) => (
  <div className="rounded-2xl border border-white/10 bg-[#0A1628] p-5" data-testid={testid}>
    <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-400">{label}</p>
    <p className="mt-2 font-display text-3xl text-[var(--cream)]">{value}</p>
  </div>
);

export default function Admin() {
  const navigate = useNavigate();
  const [ok, setOk] = useState(false);
  const [stats, setStats] = useState(null);
  const [excs, setExcs] = useState([]);
  const [archivedExcs, setArchivedExcs] = useState([]);
  const [orders, setOrders] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [editing, setEditing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [seatsDrafts, setSeatsDrafts] = useState({});

  const load = useCallback(async () => {
    try {
      const [s, e, a, o, c] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/excursions"),
        api.get("/admin/excursions/archived"),
        api.get("/admin/orders"),
        api.get("/admin/coupons"),
      ]);
      setStats(s.data);
      setExcs(Array.isArray(e.data) ? e.data : []);
      setArchivedExcs(Array.isArray(a.data) ? a.data : []);
      setOrders(Array.isArray(o.data) ? o.data : []);
      setCoupons(Array.isArray(c.data) ? c.data : []);
      setOk(true);
    } catch (err) {
      if (err?.response?.status === 401) {
        localStorage.removeItem("vr_token");
        navigate("/admin");
      } else toast.error(errMsg(err));
    }
  }, [navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const logout = async () => {
    await api.post("/auth/logout").catch(() => {});
    localStorage.removeItem("vr_token");
    navigate("/admin");
  };

  const archive = async (e) => {
    if (!window.confirm(`Arquivar "${e.title}"? Ela sairá do site, mas os pedidos ficam guardados.`)) return;
    try {
      await api.delete(`/admin/excursions/${e.id}`);
      toast.success("Excursão arquivada");
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const restore = async (e) => {
    try {
      await api.patch(`/admin/excursions/${e.id}/restore`);
      toast.success("Excursão restaurada");
      await load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const permanentlyDelete = async (e) => {
    if (!window.confirm(`Excluir permanentemente "${e.title}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await api.delete(`/admin/excursions/${e.id}/permanent`);
      toast.success("Excursão excluída permanentemente");
      await load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const updateSeats = async (e, payload) => {
    try {
      await api.patch(`/admin/excursions/${e.id}/seats`, payload);
      toast.success("Vagas atualizadas");
      await load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  if (!ok) return <main className="flex min-h-screen items-center justify-center font-mono text-sm text-slate-400">Carregando painel…</main>;

  return (
    <main className="min-h-screen px-5 pb-20 sm:px-10" data-testid="admin-dashboard">
      <header className="mx-auto flex h-20 max-w-[1300px] items-center justify-between border-b border-white/10">
        <Logo />
        <button onClick={logout} data-testid="admin-logout-button" className="flex items-center gap-2 text-sm text-slate-300 hover:text-[#D4AF37]"><LogOut className="h-4 w-4" /> Sair</button>
      </header>
      <div className="mx-auto max-w-[1300px] pt-10">
        <h1 className="font-display text-5xl text-[var(--cream)]">Painel da agência</h1>
        {["demo", "unavailable"].includes(stats?.payment_mode) && (
          <p className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100" data-testid="admin-demo-warning">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> Pagamentos InfinitePay indisponíveis: configure INFINITEPAY_API_KEY no servidor.
          </p>
        )}
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Faturamento" value={brl(stats?.revenue)} testid="stat-revenue" />
          <Stat label="Passagens vendidas" value={stats?.seats_sold ?? 0} testid="stat-seats" />
          <Stat label="Excursões ativas" value={stats?.active_excursions ?? 0} testid="stat-active" />
          <Stat label="Próximo embarque" value={stats?.next_departure ? fmtDate(stats.next_departure.date, { day: "2-digit", month: "short" }) : "—"} testid="stat-next" />
        </div>

        <Tabs defaultValue="orders" className="mt-10">
          <TabsList className="bg-[#0A1628]">
            <TabsTrigger value="orders" data-testid="tab-orders">Pedidos</TabsTrigger>
            <TabsTrigger value="excursions" data-testid="tab-excursions">Excursões</TabsTrigger>
            <TabsTrigger value="archived-excursions" data-testid="tab-archived-excursions">Arquivadas ({archivedExcs.length})</TabsTrigger>
            <TabsTrigger value="coupons" data-testid="tab-coupons">Cupons</TabsTrigger>
          </TabsList>
          <TabsContent value="coupons" className="mt-6"><CouponList coupons={coupons} excursions={excs} onChange={load} /></TabsContent>
          <TabsContent value="orders" className="mt-6"><OrdersTable orders={orders} onOrderDeleted={load} /></TabsContent>
          <TabsContent value="excursions" className="mt-6">
            <button onClick={() => { setEditing(null); setFormOpen(true); }} data-testid="admin-create-excursion-button" className="mb-5 flex items-center gap-2 rounded-full bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#050D1A] hover:bg-[#F3E5AB]">
              <Plus className="h-4 w-4" /> Nova excursão
            </button>
            <div className="grid gap-3">
              {excs.map((e) => (
                <div key={e.id} className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0A1628] p-4 sm:flex-row sm:items-center" data-testid={`admin-excursion-${e.id}`}>
                  <img src={e.image} alt="" className="h-20 w-full rounded-xl object-cover sm:w-32" />
                  <div className="flex-1">
                    <p className="font-display text-2xl text-[var(--cream)]">{e.title} {!e.active && <span className="ml-2 font-mono text-[10px] uppercase text-slate-400">oculta</span>}</p>
                    <p className="text-sm text-slate-300">{fmtDate(e.date)} · {brl(e.price)} · {e.seats_sold}/{e.total_seats} vendidas · {e.seats_left} livres</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => updateSeats(e, { delta: -1 })} disabled={e.seats_left <= 0} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-slate-200 hover:border-[#D4AF37] disabled:opacity-40" title="Diminuir uma vaga"><Minus className="h-4 w-4" /></button>
                      <button type="button" onClick={() => updateSeats(e, { delta: 1 })} disabled={e.seats_left >= e.total_seats} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-slate-200 hover:border-[#D4AF37] disabled:opacity-40" title="Adicionar uma vaga"><Plus className="h-4 w-4" /></button>
                      <input
                        type="number"
                        min="0"
                        max={e.total_seats}
                        value={seatsDrafts[e.id] ?? e.seats_left}
                        onChange={(event) => setSeatsDrafts((current) => ({ ...current, [e.id]: event.target.value }))}
                        className="h-9 w-20 rounded-lg border border-white/15 bg-[#050D1A] px-2 text-center text-sm text-white"
                        aria-label={`Vagas disponíveis de ${e.title}`}
                        data-testid={`admin-seats-input-${e.id}`}
                      />
                      <button
                        type="button"
                        onClick={() => updateSeats(e, { seats_left: Math.max(0, Number(seatsDrafts[e.id] ?? e.seats_left)) })}
                        className="h-9 rounded-full border border-[#D4AF37]/50 px-3 text-xs text-[#D4AF37] hover:bg-[#D4AF37]/10"
                        data-testid={`admin-seats-save-${e.id}`}
                      >
                        Definir vagas
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setEditing(e); setFormOpen(true); }} data-testid={`admin-edit-${e.id}`} className="flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm hover:border-[#D4AF37]"><Pencil className="h-3.5 w-3.5" /> Editar</button>
                    <button onClick={() => archive(e)} data-testid={`admin-archive-${e.id}`} className="flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm text-rose-300 hover:border-rose-400"><Archive className="h-3.5 w-3.5" /> Arquivar</button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>
          <TabsContent value="archived-excursions" className="mt-6">
            {archivedExcs.length === 0 ? (
              <p className="rounded-2xl border border-white/10 bg-[#0A1628] p-6 text-sm text-slate-400" data-testid="admin-archived-empty">
                Não há excursões arquivadas.
              </p>
            ) : (
              <div className="grid gap-3">
                {archivedExcs.map((e) => (
                  <div key={e.id} className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0A1628] p-4 sm:flex-row sm:items-center" data-testid={`admin-archived-excursion-${e.id}`}>
                    <img src={e.image} alt="" className="h-20 w-full rounded-xl object-cover sm:w-32" />
                    <div className="flex-1">
                      <p className="font-display text-2xl text-[var(--cream)]">{e.title}</p>
                      <p className="text-sm text-slate-300">{fmtDate(e.date)} · {brl(e.price)} · {e.seats_sold}/{e.total_seats} vendidas · {e.seats_left} livres</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => { setEditing(e); setFormOpen(true); }}
                        data-testid={`admin-edit-archived-excursion-${e.id}`}
                        className="flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-sm hover:border-[#D4AF37]"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => restore(e)}
                        data-testid={`admin-restore-excursion-${e.id}`}
                        className="flex items-center gap-1.5 rounded-full border border-emerald-400/40 px-4 py-2 text-sm text-emerald-200 hover:bg-emerald-400/10"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => permanentlyDelete(e)}
                        data-testid={`admin-delete-excursion-permanently-${e.id}`}
                        className="flex items-center gap-1.5 rounded-full border border-rose-400/40 px-4 py-2 text-sm text-rose-300 hover:bg-rose-400/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Excluir permanentemente
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
      <ExcursionForm open={formOpen} onOpenChange={setFormOpen} initial={editing} onSaved={load} />
    </main>
  );
}
