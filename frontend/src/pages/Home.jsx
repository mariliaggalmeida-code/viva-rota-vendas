import { useQuery } from "@tanstack/react-query";
import { QrCode, Ticket, Users, MessageCircle } from "lucide-react";
import { Header } from "../components/site/Header";
import { Footer } from "../components/site/Footer";
import { Hero } from "../components/site/Hero";
import { Marquee } from "../components/site/Marquee";
import { ExcursionCard } from "../components/site/ExcursionCard";
import { Reveal, Eyebrow } from "../components/site/Motion";
import { api } from "../lib/api";

const spanFor = (i) =>
  i === 0 ? "md:col-span-6 lg:col-span-8 lg:row-span-2" : i === 1 ? "md:col-span-3 lg:col-span-4 lg:row-span-2" : "md:col-span-3 lg:col-span-4";

const Excursions = ({ items, loading }) => (
  <section id="excursoes" className="mx-auto max-w-[1400px] px-5 py-28 sm:px-10" data-testid="excursions-section">
    <Reveal className="mb-14 flex flex-col justify-between gap-6 md:flex-row md:items-end">
      <div>
        <Eyebrow>Próximas saídas</Eyebrow>
        <h2 className="mt-4 font-display text-5xl leading-[0.95] text-[var(--cream)] sm:text-6xl lg:text-7xl">
          Escolha a sua <em className="gold-text">próxima</em> rota.
        </h2>
      </div>
      <p className="max-w-sm text-base text-slate-300">Vagas limitadas por ônibus. Garanta a sua passagem e receba tudo no WhatsApp.</p>
    </Reveal>
    {loading && <p className="font-mono text-sm text-slate-400" data-testid="excursions-loading">Carregando excursões…</p>}
    {!loading && items.length === 0 && (
      <p className="font-display text-3xl text-slate-300" data-testid="excursions-empty">Novas excursões em breve.</p>
    )}
    <div className="grid grid-cols-1 gap-5 md:grid-cols-6 lg:auto-rows-[290px] lg:grid-cols-12">
      {items.map((e, i) => (
        <Reveal key={e.id} delay={(i % 3) * 0.08} className={`${spanFor(i)} h-full`}>
          <ExcursionCard exc={e} index={i} variant={i === 0 ? "big" : "small"} />
        </Reveal>
      ))}
    </div>
  </section>
);

const steps = [
  { icon: Ticket, t: "Escolha a saída", d: "Veja data, ponto de embarque, roteiro e vagas restantes de cada excursão." },
  { icon: Users, t: "Dados dos passageiros", d: "Nome, CPF, telefone e e-mail de cada pessoa — e um WhatsApp válido para receber as passagens." },
  { icon: QrCode, t: "Escolha sua forma de pagamento", d: "Pague com cartão de crédito, débito, escaneie o QR code ou copie o código Pix. Tem cupom de grupo ou família? Aplique no checkout." },
  { icon: MessageCircle, t: "Passagem no WhatsApp", d: "Com o pagamento confirmado, sua passagem e instruções de embarque chegam no número informado." },
];

const HowItWorks = () => (
  <section id="como-funciona" className="bg-[var(--cream)] px-5 py-28 text-[#050D1A] sm:px-10" data-testid="how-section">
    <div className="mx-auto max-w-[1400px]">
      <Reveal>
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-[#8a6d12]">Como funciona</p>
        <h2 className="mt-4 max-w-4xl font-display text-5xl leading-[0.95] sm:text-6xl lg:text-7xl">
          Da escolha ao embarque em <em>quatro</em> passos.
        </h2>
      </Reveal>
      <div className="mt-16 grid gap-px overflow-hidden rounded-[28px] border border-[#050D1A]/15 bg-[#050D1A]/15 md:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <Reveal key={s.t} delay={i * 0.08} className="h-full">
            <div className="group flex h-full flex-col bg-[var(--cream)] p-8 transition-colors duration-500 hover:bg-[#050D1A] hover:text-[var(--cream)]" data-testid={`how-step-${i}`}>
              <div className="flex items-center justify-between">
                <span className="font-display text-6xl italic text-[#8a6d12] transition-colors duration-500 group-hover:text-[#D4AF37]">0{i + 1}</span>
                <s.icon className="h-6 w-6 transition-transform duration-500 group-hover:rotate-12" />
              </div>
              <h3 className="mt-14 font-display text-3xl">{s.t}</h3>
              <p className="mt-3 text-sm leading-relaxed opacity-80">{s.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  </section>
);

export default function Home() {
  const { data, isLoading } = useQuery({
    queryKey: ["excursions"],
    queryFn: async () => {
      const response = await api.get("/excursions");
      return Array.isArray(response.data) ? response.data : [];
    },
  });
  const items = data || [];
  const loading = isLoading;

  const next = items.find((e) => (e?.seats_left ?? 0) > 0) || items[0];

  return (
    <main data-testid="home-page">
      <Header />
      <Hero next={next} />
      <Marquee />
      <Excursions items={items} loading={loading} />
      <HowItWorks />
      <Footer />
    </main>
  );
}


