import { useState } from "react";

export const LogoMark = ({ className = "h-9 w-9" }) => (
  <img src="/logo.png" alt="Viva Rota" className={className} />
);

export const Logo = () => {
  const [imageFailed, setImageFailed] = useState(false);
  if (imageFailed) {
    return (
      <span className="flex h-32 items-center font-display text-4xl font-semibold text-[#D4AF37]" role="img" aria-label="Viva Rota" data-testid="brand-logo">
        Viva Rota
      </span>
    );
  }
  return (
    <img
      src="/logo.png"
      alt="Viva Rota"
      className="h-32 w-auto"
      data-testid="brand-logo"
      onError={() => setImageFailed(true)}
    />
  );
};

export const CadasturLogo = ({ className = "h-16 w-auto", testid = "cadastur-logo" }) => (
  <picture>
    <source srcSet="/cadastur.webp" type="image/webp" />
    <img
      src="/cadastur.webp"
      alt="Cadastur"
      className={className}
      data-testid={testid}
      onError={(event) => {
        if (event.currentTarget.dataset.fallback !== "png") {
          event.currentTarget.dataset.fallback = "png";
          event.currentTarget.src = "/cadastur.png.webp";
        } else {
          event.currentTarget.src = "/cadastur.png";
        }
      }}
    />
  </picture>
);

