import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Logo } from "../components/site/Logo";
import { Field } from "../components/site/Field";
import { api, errMsg } from "../lib/api";

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/login", { email: email.trim().toLowerCase(), password });
      localStorage.setItem("vr_token", data.token);
      navigate("/admin/painel");
    } catch (err) {
      setError(errMsg(err));
    }
    setLoading(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-5" data-testid="admin-login-page">
      <form onSubmit={submit} autoComplete="off" className="w-full max-w-md rounded-[32px] border border-[#D4AF37]/25 bg-[#0A1628] p-8 sm:p-10">
        <Logo />
        <h1 className="mt-10 font-display text-4xl text-[var(--cream)]">Área da agência</h1>
        <p className="mt-2 text-sm text-slate-300">Gerencie excursões, vagas e pedidos.</p>
        <div className="mt-8 space-y-4">
          <Field label="E-mail" type="email" autoComplete="off" testid="admin-login-email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Field label="Senha" type="password" autoComplete="new-password" testid="admin-login-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {error && <p className="mt-4 text-sm text-rose-300" data-testid="admin-login-error">{error}</p>}
        <button type="submit" disabled={loading} data-testid="admin-login-submit" className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-[#D4AF37] py-4 font-semibold text-[#050D1A] transition-colors hover:bg-[#F3E5AB] disabled:opacity-60">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
        </button>
      </form>
    </main>
  );
}


