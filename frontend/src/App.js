import "@/App.css";
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Routes, Route, useLocation, useSearchParams } from "react-router-dom";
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

function AppRoutes() {
  const location = useLocation();
  const isPaymentReturn = location.pathname.startsWith("/pagamento/pix/")
    || (location.pathname === "/" && new URLSearchParams(location.search).has("order_nsu"));

  return (
    <>
      {!isPaymentReturn && (
        <>
          <SmoothScroll />
          <div className="grain" aria-hidden="true" />
          <Toaster theme="dark" position="top-center" toastOptions={{ style: { background: "#0A1628", border: "1px solid rgba(212,175,55,.3)", color: "#F3EAD3" } }} />
          <CookieBanner />
        </>
      )}
      <Suspense fallback={null}>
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
    </>
  );
}

function App() {
  return <BrowserRouter><AppRoutes /></BrowserRouter>;
}

export default App;
