import { useNavigate } from "react-router-dom";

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
      <div className="flex w-full max-w-sm flex-col gap-4">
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
