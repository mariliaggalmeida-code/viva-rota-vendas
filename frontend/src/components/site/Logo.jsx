export const LogoMark = ({ className = "h-9 w-9" }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <circle cx="32" cy="32" r="29" fill="none" stroke="#D4AF37" strokeOpacity=".35" strokeWidth="1" />
    <circle cx="32" cy="32" r="21" fill="none" stroke="#D4AF37" strokeWidth="1.6" />
    <path d="M14 40c8-2 12-14 18-14s10 10 18 6" fill="none" stroke="#D4AF37" strokeWidth="3" strokeLinecap="round" />
    <path d="M32 6l3 9-3-2-3 2z" fill="#D4AF37" />
    <circle cx="50" cy="32" r="2.8" fill="#F3E5AB" />
    <circle cx="14" cy="40" r="2" fill="#F3E5AB" />
  </svg>
);

export const Logo = () => (
  <img
    src="/logo.png"
    alt="Viva Rota"
    className="h-10 w-auto"
    data-testid="brand-logo"
  />
);

