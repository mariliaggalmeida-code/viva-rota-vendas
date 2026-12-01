const words = ["Forma de pagamento facilitada", "Passagem no WhatsApp", "Muitos lugares para escolher", "Pix", "Crédito", "Débito"];

const Row = () => (
  <div className="flex shrink-0 items-center">
    {words.map((w) => (
      <span key={w} className="flex items-center">
        <span className="px-8 font-display text-4xl italic text-[var(--cream)] sm:text-6xl">{w}</span>
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#D4AF37]" fill="currentColor" aria-hidden="true">
          <path d="M12 0l2.4 9.6L24 12l-9.6 2.4L12 24l-2.4-9.6L0 12l9.6-2.4z" />
        </svg>
      </span>
    ))}
  </div>
);

export const Marquee = () => (
  <section className="marquee-wrap relative overflow-hidden border-y border-[#D4AF37]/20 bg-[#0A1628] py-8" data-testid="editorial-marquee">
    <div className="marquee-track flex">
      <Row />
      <Row />
    </div>
  </section>
);

