import { useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, Lock, X, ArrowUpRight } from "lucide-react";
import { CadasturLogo, LogoMark } from "./Logo";
import { LegalModal } from "./Legal";

const WHATSAPP_URL = `https://wa.me/5519982148704?text=${encodeURIComponent("Olá! Vim pelo site da Viva Rota e gostaria de mais informações.")}`;

export const Footer = () => {
  const [openContact, setOpenContact] = useState(false);
  const [legal, setLegal] = useState(null);

  return (
    <>
      <footer className="relative overflow-hidden border-t border-[#D4AF37]/15 bg-[#030913] px-5 pb-10 pt-20 sm:px-10" data-testid="site-footer">
        <div className="mx-auto max-w-[1400px]">
          <div className="grid gap-12 md:grid-cols-3 xl:grid-cols-[390px_1fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3 xl:flex-nowrap">
                <LogoMark className="h-[120px] w-[120px] shrink-0 object-contain" />
                <div className="min-w-0 max-w-full sm:max-w-[260px]">
                  <CadasturLogo className="h-10 w-auto max-w-full object-contain" />
                </div>
              </div>
              <p className="mt-6 max-w-xs text-sm leading-relaxed text-slate-400">
                Viva Rota · Viagens, Destinos &amp; Experiências.
              </p>
              <p className="mt-4 max-w-md text-xs leading-6 text-slate-400">
                Viva Rota Viagens Destinos e Experiências | 70.891.629 MARILIA GABRIELA DE ALMEIDA GOMES | CNPJ e Cadastur: 70.891.629/0001-54 | Rua Fidelcino da Silva Lesse, 109 - Parque Residencial São Clemente, Monte Mor/SP - CEP 13197-232 | Contato: (19) 98214-8704 | vivarotaviagens.sac@gmail.com
              </p>
            </div>

            <div className="font-mono text-xs uppercase tracking-[0.2em] text-slate-400">
              <p className="mb-4 text-[#D4AF37]">Atendimento</p>
              <button
                type="button"
                onClick={() => setOpenContact(true)}
                data-testid="footer-contact-button"
                className="inline-flex items-center gap-2 text-left uppercase tracking-[0.2em] text-slate-300 transition-colors hover:text-[#D4AF37]"
              >
                <MessageCircle className="h-4 w-4 text-[#D4AF37]" />
                Fale conosco
              </button>
            </div>

            <div className="font-mono text-xs uppercase tracking-[0.2em] text-slate-400">
              <p className="mb-4 text-[#D4AF37]">Acesso restrito</p>
              <Link
                to="/admin"
                data-testid="footer-admin-link"
                className="inline-flex items-center gap-2 text-slate-300 transition-colors hover:text-[#D4AF37]"
              >
                <Lock className="h-4 w-4 text-[#D4AF37]" />
                Área da agência
              </Link>
              <div className="mt-6 flex flex-col gap-3">
                <button type="button" onClick={() => setLegal("terms")} className="text-left normal-case tracking-normal text-slate-300 hover:text-[#D4AF37]">Termos de Uso</button>
                <button type="button" onClick={() => setLegal("privacy")} className="text-left normal-case tracking-normal text-slate-300 hover:text-[#D4AF37]">Política de Privacidade (LGPD)</button>
              </div>
            </div>
          </div>

          <p className="mt-20 select-none font-display text-[22vw] font-semibold italic leading-[0.8] tracking-tight text-[#D4AF37]/[0.09] md:text-[16vw]">
            Viva Rota
          </p>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">
            © {new Date().getFullYear()} Viva Rota · Viagens, Destinos &amp; Experiências
          </p>
        </div>
      </footer>

      {openContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm" onClick={() => setOpenContact(false)}>
          <div
            className="relative w-full max-w-md rounded-[26px] border border-[#D4AF37]/35 bg-[#050D1A] p-7 text-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOpenContact(false)}
              aria-label="Fechar"
              className="absolute right-5 top-5 rounded-full p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#D4AF37]">Fale conosco</p>
            <h3 className="mt-2 font-display text-3xl text-[var(--cream)]">Atendimento Viva Rota</h3>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Nossa equipe está à disposição para ajudar. Envie sua mensagem, dúvida ou solicitação pelo WhatsApp.
            </p>

            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-[#D4AF37] px-6 py-4 text-sm font-semibold text-[#050D1A] transition-colors hover:bg-[#F3E5AB]"
            >
              Ir para o WhatsApp <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}
      {legal && <LegalModal type={legal} onClose={() => setLegal(null)} />}
    </>
  );
};
