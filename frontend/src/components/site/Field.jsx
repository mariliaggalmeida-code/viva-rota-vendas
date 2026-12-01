import { Label } from "../ui/label";

export const Field = ({ label, error, testid, className = "", ...props }) => (
  <div className={className}>
    <Label className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-slate-100">{label}</Label>
    <input
      autoComplete="new-password"
      data-testid={testid}
      className={`mt-2 h-12 w-full rounded-xl border border-white/30 bg-[#132644] px-4 text-base text-white placeholder:text-slate-300/75 outline-none transition-colors focus:border-[#D4AF37] focus:bg-[#193258] focus:ring-2 focus:ring-[#D4AF37]/30 ${error ? "border-rose-400" : ""}`}
      {...props}
    />
    {error && <p className="mt-1.5 text-xs font-medium text-rose-300" data-testid={`${testid}-error`}>{error}</p>}
  </div>
);
