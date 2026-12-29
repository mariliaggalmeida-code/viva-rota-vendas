import { useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Logo } from "../components/site/Logo";
import { api, brl, errMsg } from "../lib/api";

const AGENCY_WHATSAPP = "5519982148704";

const getReceiptUrl = (value) => {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
};

export default function PixPayment() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const orderNsu = searchParams.get("order_nsu") || id || "";
  const [receiptUrl, setReceiptUrl] = useState(() => getReceiptUrl(searchParams.get("receipt_url")));
  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState(false);
  const [whatsappUrl, setWhatsappUrl] = useState("");

  const confirmAndOpenWhatsApp = async () => {
    if (!orderNsu) {
      setFeedback("Não encontramos o número do pedido nesta página. Entre em contato com a agência pelo WhatsApp.");
      setFeedbackError(true);
      setWhatsappUrl(`https://wa.me/${AGENCY_WHATSAPP}`);
      return;
    }

    const whatsappWindow = window.open("about:blank", "_blank");
    if (whatsappWindow) whatsappWindow.opener = null;
    setConfirming(true);
    setFeedback("");
    setFeedbackError(false);
    let responseMessage = "";
    let responseOrder = null;
    let responseReceiptUrl = receiptUrl;

    try {
      const { data } = await api.post(`/orders/${encodeURIComponent(orderNsu)}/confirm-by-client`, {
        receipt_url: receiptUrl || undefined,
        transaction_nsu: searchParams.get("transaction_nsu") || undefined,
        slug: searchParams.get("slug") || undefined,
        status: searchParams.get("status") || undefined,
      });
      responseOrder = data;
      const verifiedReceiptUrl = getReceiptUrl(data.receipt_url);
      if (verifiedReceiptUrl) {
        responseReceiptUrl = verifiedReceiptUrl;
        setReceiptUrl(verifiedReceiptUrl);
      }
      if (["paid", "confirmed", "confirmado", "pago"].includes(String(data.status).toLowerCase())) {
        responseMessage = "Pagamento confirmado. O WhatsApp abrirá com os dados do pedido.";
      } else {
        responseMessage = "Pedido enviado para conferência. Você pode falar com a agência pelo WhatsApp.";
      }
    } catch (error) {
      responseMessage = `Não foi possível confirmar o pagamento automaticamente (${errMsg(error)}). Você ainda pode falar com a agência pelo WhatsApp.`;
      setFeedbackError(true);
    } finally {
      setConfirming(false);
    }

    const name = responseOrder?.passenger_names?.[0]
      || searchParams.get("name")
      || "";
    const amountValue = Number(responseOrder?.amount ?? searchParams.get("amount"));
    const amountLine = Number.isFinite(amountValue) && amountValue > 0
      ? `Valor: ${brl(amountValue)}`
      : "";
    const message = [
      "Olá! Fiz o pagamento e gostaria de confirmar o recebimento e receber minhas passagens.",
      name ? `Nome: ${String(name).replace(/[\r\n]+/g, " ")}` : "",
      `Pedido (order_nsu): ${orderNsu}`,
      amountLine,
      responseReceiptUrl ? `Comprovante: ${responseReceiptUrl}` : "",
    ].filter(Boolean).join("\n");
    const destination = `https://wa.me/${AGENCY_WHATSAPP}?text=${encodeURIComponent(message)}`;
    setFeedback(responseMessage);

    if (whatsappWindow) {
      whatsappWindow.location.href = destination;
    } else {
      setWhatsappUrl(destination);
      setFeedback(`${responseMessage} Se o WhatsApp não abrir, use o link abaixo.`);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#050D1A] px-5">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
        <Logo />
        <p className="font-display text-3xl text-[var(--cream)]">Obrigado pela compra!</p>
        <p className="rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-4 text-sm leading-relaxed text-amber-100" data-testid="payment-return-notice">
          Para concluir e receber as passagens pelo WhatsApp, clique no botão abaixo.
        </p>
        {feedback && <p role="status" aria-live="polite" className={`text-sm ${feedbackError ? "text-amber-200" : "text-emerald-200"}`}>{feedback}</p>}
        <button
          type="button"
          onClick={confirmAndOpenWhatsApp}
          disabled={confirming}
          data-testid="payment-confirm-whatsapp-button"
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-4 font-semibold text-[#04210f] transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
        >
          {confirming ? <Loader2 className="h-5 w-5 animate-spin" /> : <MessageCircle className="h-5 w-5" />}
          {confirming ? "Confirmando pedido…" : "Confirmar e enviar no WhatsApp"}
        </button>
        {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" className="text-sm text-[#4ade80] underline">Abrir WhatsApp</a>}
        {receiptUrl && (
          <a href={receiptUrl} target="_blank" rel="noreferrer" className="text-sm text-[#D4AF37] underline" data-testid="payment-return-receipt-link">
            Ver comprovante
          </a>
        )}
        <button
          type="button"
          onClick={() => navigate("/", { replace: true })}
          className="w-full rounded-full border border-white/25 px-6 py-4 font-semibold text-[var(--cream)] transition-colors hover:border-[#D4AF37]"
        >
          Voltar ao site
        </button>
      </div>
    </main>
  );
}
