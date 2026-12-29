import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Copy, Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Header } from "../components/site/Header";
import { Confirmed } from "../components/site/Confirmed";
import { Eyebrow } from "../components/site/Motion";
import { api, brl, errMsg } from "../lib/api";

const useCountdown = (iso) => {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, new Date(iso || 0).getTime() - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [iso]);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return { left, label: `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` };
};

export default function PixPayment() {
  const { id } = useParams();
  const params = new URLSearchParams(window.location.search);
  const orderId = id || params.get("order_nsu");
  const returnOrderNsu = params.get("order_nsu");
  const transactionNsu = params.get("transaction_nsu");
  const slug = params.get("slug") || params.get("invoice_slug");
  const captureMethod = params.get("capture_method");
  let receiptUrl = null;
  try {
    const parsedReceiptUrl = new URL(params.get("receipt_url"));
    if (parsedReceiptUrl.protocol === "https:") receiptUrl = parsedReceiptUrl.href;
  } catch {
    receiptUrl = null;
  }
  const [order, setOrder] = useState(null);
  const [simulating, setSimulating] = useState(false);
  const { left, label } = useCountdown(order?.pix_expires_at);
  const hasExternalCheckout = Boolean(order?.pix_ticket_url);

  const load = useCallback(() => {
    if (!orderId) return Promise.resolve();
    return api.get(`/orders/${orderId}/status`).then((r) => setOrder(r.data)).catch(() => {});
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    if (returnOrderNsu === orderId && transactionNsu && slug) {
      api.post(`/orders/${orderId}/confirm-return`, {
        order_nsu: returnOrderNsu,
        transaction_nsu: transactionNsu,
        slug,
      }).then((r) => setOrder(r.data)).catch(() => load());
      return;
    }
    load();
  }, [orderId, returnOrderNsu, transactionNsu, slug, load]);

  useEffect(() => {
    if (!order || order.status !== "pending") return undefined;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [order, load]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order?.pix_qr_code || "");
      toast.success("Código Pix copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  const simulate = async () => {
    setSimulating(true);
    try {
      const { data } = await api.post(`/orders/${orderId}/demo-pay`);
      setOrder(data);
    } catch (e) {
      toast.error(errMsg(e));
    }
    setSimulating(false);
  };

  return (
    <main className="min-h-screen px-5 pb-24 pt-32 sm:px-10" data-testid="pix-page">
      <Header />
      {!order && <p className="text-center font-mono text-sm text-slate-400">Carregando…</p>}
      {order?.status === "paid" && (
        <div className="mx-auto max-w-xl space-y-4">
          <Confirmed order={order} />
          {(order.payment_method || captureMethod) && (
            <p className="text-center text-sm text-slate-400" data-testid="payment-capture-method">
              Forma de pagamento: {order.payment_method || captureMethod}
            </p>
          )}
          {receiptUrl && (
            <a
              href={receiptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-full border border-white/20 py-3 text-center text-[var(--cream)] transition-colors hover:border-[#D4AF37]"
              data-testid="payment-receipt-link"
            >
              Ver comprovante
            </a>
          )}
        </div>
      )}
      {order && ["rejected", "cancelled", "error"].includes(order.status) && (
        <p className="text-center font-display text-4xl text-[var(--cream)]" data-testid="pix-failed">Pagamento não concluído. Tente novamente.</p>
      )}
      {order?.status === "pending" && (
        <div className="mx-auto grid max-w-5xl items-center gap-12 lg:grid-cols-2">
          <div>
            <Eyebrow>Pedido {order.code}</Eyebrow>
            <h1 className="mt-4 font-display text-5xl leading-[0.95] text-[var(--cream)] sm:text-6xl">
              {hasExternalCheckout ? <>Confirme seu <em className="gold-text">pagamento</em></> : <>Pague com <em className="gold-text">Pix</em></>}
            </h1>
            <p className="mt-5 text-base text-slate-300">
              {hasExternalCheckout
                ? "Estamos aguardando a confirmação do pagamento. Esta página será atualizada automaticamente."
                : "Abra o app do seu banco, escolha Pix > Ler QR code, ou copie o código abaixo. A confirmação aparece aqui automaticamente."}
            </p>
            <div className="mt-8 grid grid-cols-2 gap-6 border-t border-white/10 pt-6">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-400">Valor</p>
                <p className="mt-1 font-display text-4xl text-[#D4AF37]" data-testid="pix-amount">{brl(order.amount)}</p>
              </div>
              {!hasExternalCheckout && <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-400">Expira em</p>
                <p className="mt-1 font-mono text-3xl text-[var(--cream)]" data-testid="pix-countdown">{left > 0 ? label : "expirado"}</p>
              </div>}
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-slate-300"><Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" /> Aguardando pagamento…</p>
          </div>

          <div className="rounded-[32px] border border-[#D4AF37]/30 bg-[#0A1628] p-6 sm:p-8">
            {hasExternalCheckout ? (
              <div className="space-y-5 text-center">
                <p className="text-sm leading-relaxed text-slate-300">
                  Se você ainda não concluiu o pagamento, volte ao checkout seguro.
                </p>
                {order.pix_ticket_url && (
                  <a
                    href={order.pix_ticket_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center rounded-full bg-[#D4AF37] px-6 py-4 text-sm font-semibold text-[#050D1A] transition-colors hover:bg-[#F3E5AB]"
                  >
                    Voltar ao pagamento
                  </a>
                )}
              </div>
            ) : (
              <>
            {order.mode === "demo" && (
              <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-100" data-testid="pix-demo-warning">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> MODO DEMONSTRAÇÃO: este QR code não é um Pix real. Configure a API de pagamento no servidor para receber pagamentos.
              </div>
            )}
            {order.pix_qr_base64 && (
              <img src={`data:image/png;base64,${order.pix_qr_base64}`} alt="QR code Pix" className="mx-auto aspect-square w-full max-w-[300px] rounded-2xl bg-white p-3" data-testid="pix-qr-image" />
            )}
            <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-slate-400">Pix copia e cola</p>
            <div className="mt-2 flex gap-2">
              <input readOnly value={order.pix_qr_code || ""} className="h-12 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#050D1A] px-3 font-mono text-xs text-slate-200" data-testid="pix-copy-code" />
              <button onClick={copy} data-testid="pix-copy-button" className="flex h-12 items-center gap-2 rounded-xl bg-[#D4AF37] px-4 font-semibold text-[#050D1A] transition-colors hover:bg-[#F3E5AB]"><Copy className="h-4 w-4" /> Copiar</button>
            </div>
            {order.mode === "demo" && (
              <button onClick={simulate} disabled={simulating} data-testid="pix-simulate-button" className="mt-5 w-full rounded-full border border-amber-300/50 py-3 text-sm text-amber-100 transition-colors hover:bg-amber-300/10">
                {simulating ? "Simulando…" : "Simular pagamento aprovado (demonstração)"}
              </button>
            )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
