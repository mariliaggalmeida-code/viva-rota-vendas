import { Fragment, useState } from "react";
import { CheckCircle2, ChevronDown, Download, ExternalLink, Loader2, MessageCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Label } from "../ui/label";
import { api, brl, errMsg, fmtDate, fmtWhats, maskCPF } from "../../lib/api";

const STATUS = {
  paid: ["Confirmado/Pago", "bg-emerald-500/15 text-emerald-300"],
  confirmado: ["Confirmado/Pago", "bg-emerald-500/15 text-emerald-300"],
  confirmed: ["Confirmado/Pago", "bg-emerald-500/15 text-emerald-300"],
  pago: ["Confirmado/Pago", "bg-emerald-500/15 text-emerald-300"],
  pending: ["Pendente", "bg-amber-500/15 text-amber-200"],
  rejected: ["Recusado", "bg-rose-500/15 text-rose-300"],
  cancelled: ["Cancelado", "bg-rose-500/15 text-rose-300"],
  refunded: ["Estornado", "bg-rose-500/15 text-rose-300"],
  error: ["Erro", "bg-rose-500/15 text-rose-300"],
};

const safeReceiptUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
};

const ticketMsg = (o) =>
  `Olá! Aqui é a Viva Rota Viagens. Seu pagamento foi confirmado.\n\n*Passagem ${o.code}*\nExcursão: ${o.excursion_title}\nData: ${fmtDate(o.excursion_date)}\nPassageiros:\n${(o.passengers || []).map((p, i) => `${i + 1}. ${p.name}`).join("\n")}\n\nBoa viagem!`;

const exportCsv = (orders) => {
  const rows = [["Pedido", "Excursão", "Data", "Passageiro", "CPF", "Telefone", "E-mail", "WhatsApp do pedido"]];
  orders.filter((o) => ["paid", "confirmed", "confirmado", "pago"].includes(String(o.status).toLowerCase())).forEach((o) =>
    (o.passengers || []).forEach((p) => rows.push([o.code, o.excursion_title, o.excursion_date, p.name, maskCPF(p.cpf), p.phone, p.email, o.whatsapp])));
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = "lista-passageiros.csv";
  a.click();
};

export const OrdersTable = ({ orders, onOrderDeleted }) => {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [authorizationCode, setAuthorizationCode] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [verifyingOrders, setVerifyingOrders] = useState(() => new Set());
  const list = orders.filter((o) => `${o.code} ${o.excursion_title} ${(o.passengers || []).map((p) => p.name).join(" ")}`.toLowerCase().includes(q.toLowerCase()));

  const verifyPayment = async (order) => {
    setVerifyingOrders((current) => new Set(current).add(order.id));
    try {
      const { data } = await api.post(`/admin/orders/${order.id}/verify-payment`);
      if (data.status === "paid") toast.success(`Pagamento do pedido ${order.code} confirmado`);
      else toast.info(`O pagamento do pedido ${order.code} ainda não foi confirmado`);
      await onOrderDeleted();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setVerifyingOrders((current) => {
        const next = new Set(current);
        next.delete(order.id);
        return next;
      });
    }
  };

  const closeDeleteDialog = (nextOpen) => {
    if (nextOpen || deleting) return;
    setDeleteTarget(null);
    setAuthorizationCode("");
  };

  const deleteOrder = async (e) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/orders/${deleteTarget.id}`, {
        data: { authorization_code: authorizationCode },
      });
      toast.success("Pedido apagado");
      setDeleteTarget(null);
      setAuthorizationCode("");
      onOrderDeleted();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar pedido, excursão ou passageiro" data-testid="orders-search-input" className="h-11 flex-1 rounded-full border border-white/15 bg-[#050D1A] px-5 text-sm text-[var(--cream)] placeholder:text-slate-500" />
        <button onClick={() => exportCsv(orders)} data-testid="orders-export-button" className="flex h-11 items-center justify-center gap-2 rounded-full border border-[#D4AF37]/40 px-5 text-sm text-[#D4AF37] hover:bg-[#D4AF37]/10">
          <Download className="h-4 w-4" /> Lista de embarque (CSV)
        </button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-white/10" data-testid="admin-orders-table">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-white/[0.03] font-mono text-[11px] uppercase tracking-[0.15em] text-slate-400">
            <tr><th className="p-4">Pedido</th><th className="p-4">Excursão</th><th className="p-4">Qtd</th><th className="p-4">Total</th><th className="p-4">Status</th><th className="p-4">WhatsApp</th><th className="p-4" /></tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-slate-400">Nenhum pedido ainda.</td></tr>}
            {list.map((o) => {
              const status = String(o.status).toLowerCase();
              const [label, cls] = STATUS[status] || [o.status, "bg-white/10"];
              const receiptUrl = safeReceiptUrl(o.receipt_url);
              return (
                <Fragment key={o.id}>
                  <tr className="border-t border-white/5 text-slate-200" data-testid={`order-row-${o.code}`}>
                    <td className="p-4 font-mono text-xs">{o.code}{o.mode === "demo" && <span className="ml-2 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] text-amber-200">DEMO</span>}</td>
                    <td className="p-4">{o.excursion_title}<div className="text-xs text-slate-400">{fmtDate(o.excursion_date)} · Pix{o.coupon_code ? ` · cupom ${o.coupon_code} (−${brl(o.discount)})` : ""}</div></td>
                    <td className="p-4">{o.quantity}</td>
                    <td className="p-4">{brl(o.amount)}</td>
                    <td className="p-4"><span className={`rounded-full px-2.5 py-1 text-xs ${cls}`}>{label}</span></td>
                    <td className="p-4">
                      <a href={`https://wa.me/${o.whatsapp}?text=${encodeURIComponent(ticketMsg(o))}`} target="_blank" rel="noreferrer" data-testid={`order-whatsapp-${o.code}`} className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366]/15 px-3 py-1.5 text-xs text-[#4ade80] hover:bg-[#25D366]/25">
                        <MessageCircle className="h-3.5 w-3.5" /> {fmtWhats(o.whatsapp)}
                      </a>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => verifyPayment(o)}
                          disabled={verifyingOrders.has(o.id)}
                          data-testid={`order-verify-payment-${o.code}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 px-3 py-1.5 text-xs text-[#D4AF37] hover:bg-[#D4AF37]/10 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {verifyingOrders.has(o.id) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          Verificar pagamento
                        </button>
                        {receiptUrl && (
                          <a
                            href={receiptUrl}
                            target="_blank"
                            rel="noreferrer"
                            data-testid={`order-receipt-${o.code}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-400/10"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Ver comprovante
                          </a>
                        )}
                        <button
                          onClick={() => { setDeleteTarget(o); setAuthorizationCode(""); }}
                          data-testid={`order-delete-${o.code}`}
                          aria-label={`Apagar pedido ${o.code}`}
                          className="rounded-full p-2 text-rose-300 transition-colors hover:bg-rose-500/10 hover:text-rose-200"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => setOpen(open === o.id ? null : o.id)} data-testid={`order-expand-${o.code}`} aria-label="Ver passageiros"><ChevronDown className={`h-4 w-4 transition-transform ${open === o.id ? "rotate-180" : ""}`} /></button>
                      </div>
                    </td>
                  </tr>
                  {open === o.id && (
                    <tr className="bg-white/[0.02]"><td colSpan={7} className="p-4">
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(o.passengers || []).map((p, i) => (
                          <div key={i} className="rounded-xl border border-white/10 p-3 text-xs text-slate-300">
                            <p className="text-sm text-[var(--cream)]">{p.name}</p>
                            <p>CPF {maskCPF(p.cpf)} · {fmtWhats(p.phone)}</p>
                            <p>{p.email}</p>
                          </div>
                        ))}
                      </div>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <Dialog open={!!deleteTarget} onOpenChange={closeDeleteDialog}>
        <DialogContent data-lenis-prevent className="max-w-md border-[#D4AF37]/25 bg-[#0A1628]" data-testid="order-delete-dialog">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl text-[var(--cream)]">Apagar pedido</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-300">
            Apagar o pedido {deleteTarget?.code}? Esta ação não pode ser desfeita.
          </p>
          <form onSubmit={deleteOrder} className="grid gap-4">
            <div>
              <Label htmlFor="order-delete-code" className="font-mono text-xs uppercase tracking-[0.16em] text-slate-100">
                Senha de autorização
              </Label>
              <input
                id="order-delete-code"
                type="password"
                autoComplete="off"
                value={authorizationCode}
                onChange={(e) => setAuthorizationCode(e.target.value)}
                data-testid="order-delete-password"
                className="mt-2 h-12 w-full rounded-xl border border-white/30 bg-[#132644] px-4 text-base text-white outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/30"
                required
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => closeDeleteDialog(false)}
                disabled={deleting}
                className="rounded-full border border-white/20 px-5 py-3 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={deleting || !authorizationCode}
                data-testid="order-delete-confirm"
                className="flex items-center gap-2 rounded-full bg-rose-500 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Apagar
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
