import axios from "axios";

const defaultBackendUrl = process.env.NODE_ENV === "production"
  ? "https://viva-rota-vendas.onrender.com"
  : "http://localhost:8001";
const backendUrl = (process.env.REACT_APP_BACKEND_URL || defaultBackendUrl).replace(/\/+$/, "");

export const API = `${backendUrl}/api`;
export const api = axios.create({ baseURL: API, timeout: 15_000, withCredentials: true });
api.interceptors.request.use((c) => {
  const t = localStorage.getItem("vr_token");
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});

export const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const parseDate = (d) => {
  const [y, m, day] = String(d || "").split("-").map(Number);
  return y ? new Date(y, (m || 1) - 1, day || 1) : null;
};
export const fmtDate = (d, opts = { day: "2-digit", month: "short", year: "numeric" }) => {
  const dt = parseDate(d);
  return dt ? dt.toLocaleDateString("pt-BR", opts).replace(".", "") : "";
};

export const digits = (v) => String(v || "").replace(/\D/g, "");
export const maskCPF = (v) =>
  digits(v).slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
export const maskPhone = (v) => {
  const d = digits(v).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};
export const validPhone = (v) => {
  const d = digits(v);
  return d.length === 11 && d[2] === "9" && d[0] !== "0";
};
export const validCPF = (v) => {
  const c = digits(v);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const i of [9, 10]) {
    let s = 0;
    for (let n = 0; n < i; n++) s += Number(c[n]) * (i + 1 - n);
    if (((s * 10) % 11) % 10 !== Number(c[i])) return false;
  }
  return true;
};
export const validEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v || "").trim());
export const fmtWhats = (v) => {
  const d = digits(v).replace(/^55/, "");
  return `+55 ${maskPhone(d)}`;
};

export const errMsg = (e) => {
  const d = e?.response?.data?.detail;
  if (!d) return "Algo deu errado. Tente novamente.";
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x?.msg || "").replace("Value error, ", "")).filter(Boolean).join(" · ");
  return String(d?.msg || d);
};

