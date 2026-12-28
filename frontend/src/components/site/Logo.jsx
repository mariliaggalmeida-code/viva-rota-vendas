export const LogoMark = ({ className = "h-9 w-9" }) => (
  <img src="/logo.png" alt="Viva Rota" className={className} />
);

export const Logo = () => (
  <img
    src="/logo.png"
    alt="Viva Rota"
    className="h-32 w-auto"
    data-testid="brand-logo"
  />
);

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

