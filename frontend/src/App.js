import "@/App.css";
import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Routes, Route, useSearchParams } from "react-router-dom";
import { Toaster } from "sonner";
import { SmoothScroll } from "./components/site/SmoothScroll";
import { CookieBanner } from "./components/site/Legal";
const Home = lazy(() => import("./pages/Home"));
const Excursion = lazy(() => import("./pages/Excursion"));
const Checkout = lazy(() => import("./pages/Checkout"));
const PixPayment = lazy(() => import("./pages/PixPayment"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const Admin = lazy(() => import("./pages/Admin"));

const Protected = ({ children }) => (localStorage.getItem("vr_token") ? children : <Navigate to="/admin" replace />);

function PublicHome() {
  const [searchParams] = useSearchParams();
  return searchParams.get("order_nsu") ? <PixPayment /> : <Home />;
}

function RouteLoadingFallback() {
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), 15_000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="min-h-screen px-5 pt-32 text-center text-slate-300" role={timedOut ? "alert" : "status"}>
      <p>{timedOut ? "A página demorou demais para abrir." : "Abrindo o retorno do pagamento…"}</p>
      {timedOut && (
        <button onClick={() => window.location.reload()} className="mt-4 rounded-full border border-[#D4AF37]/60 px-5 py-2">
          Tentar novamente
        </button>
      )}
      <a href="/" className="mt-4 block underline">Voltar ao site</a>
    </main>
  );
}

function App() {
  return (
    <BrowserRouter>
      <SmoothScroll />
      <div className="grain" aria-hidden="true" />
      <Toaster theme="dark" position="top-center" toastOptions={{ style: { background: "#0A1628", border: "1px solid rgba(212,175,55,.3)", color: "#F3EAD3" } }} />
      <CookieBanner />
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<PublicHome />} />
          <Route path="/excursao/:id" element={<Excursion />} />
          <Route path="/checkout/:id" element={<Checkout />} />
          <Route path="/pagamento/pix/:id" element={<PixPayment />} />
          <Route path="/admin" element={<AdminLogin />} />
          <Route path="/admin/painel" element={<Protected><Admin /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
