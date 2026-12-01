import "@/App.css";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import { SmoothScroll } from "./components/site/SmoothScroll";
import Home from "./pages/Home";
import Excursion from "./pages/Excursion";
import Checkout from "./pages/Checkout";
import PixPayment from "./pages/PixPayment";
import AdminLogin from "./pages/AdminLogin";
import Admin from "./pages/Admin";

const Protected = ({ children }) => (localStorage.getItem("vr_token") ? children : <Navigate to="/admin" replace />);

function App() {
  return (
    <BrowserRouter>
      <SmoothScroll />
      <div className="grain" aria-hidden="true" />
      <Toaster theme="dark" position="top-center" toastOptions={{ style: { background: "#0A1628", border: "1px solid rgba(212,175,55,.3)", color: "#F3EAD3" } }} />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/excursao/:id" element={<Excursion />} />
        <Route path="/checkout/:id" element={<Checkout />} />
        <Route path="/pagamento/pix/:id" element={<PixPayment />} />
        <Route path="/admin" element={<AdminLogin />} />
        <Route path="/admin/painel" element={<Protected><Admin /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
