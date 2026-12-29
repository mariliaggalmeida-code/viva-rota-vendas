import { useNavigate } from "react-router-dom";
import { Logo } from "../components/site/Logo";

const getReceiptUrl = () => {
  const value = new URLSearchParams(window.location.search).get("receipt_url");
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
  const receiptUrl = getReceiptUrl();

  const openReceipt = () => {
    if (receiptUrl) window.open(receiptUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#050D1A] px-5">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
        <Logo />
        <p className="font-display text-3xl text-[var(--cream)]">Obrigado pela compra!</p>
        <p className="mb-4 text-sm leading-relaxed text-slate-300">
          Suas passagens e as demais informações serão enviadas pelo WhatsApp em breve.
        </p>
        <button
          type="button"
          onClick={openReceipt}
          disabled={!receiptUrl}
          className="w-full rounded-full bg-[#D4AF37] px-6 py-4 font-semibold text-[#050D1A] transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
        >
          Abrir comprovante
        </button>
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
