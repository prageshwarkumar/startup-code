import { Link } from "react-router-dom";
import { Loader2, PackageOpen } from "lucide-react";
import type { ReactNode } from "react";

export const Spinner = ({ label = "Loading" }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-2 py-16 text-muted"><Loader2 className="animate-spin" size={20} /> {label}</div>
);

export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
    {message}{onRetry && <button onClick={onRetry} className="ml-2 font-bold underline">Try again</button>}
  </div>
);

export const Empty = ({ title, text, to, cta }: { title: string; text?: string; to?: string; cta?: string }) => (
  <div className="card mx-auto flex max-w-lg flex-col items-center gap-3 px-6 py-12 text-center">
    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-lavender"><PackageOpen /></span>
    <h3 className="text-lg">{title}</h3>
    {text && <p className="text-sm text-muted">{text}</p>}
    {to && cta && <Link to={to} className="btn btn-primary mt-2">{cta}</Link>}
  </div>
);

export const PageHeader = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-3xl sm:text-4xl">{title}</h1>
      {text && <p className="mt-2 max-w-2xl text-muted">{text}</p>}
    </div>
    {children}
  </div>
);

export const Field = ({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) => (
  <label className="block">
    <span className="label">{label}</span>
    {children}
    {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    {error && <span className="mt-1 block text-xs font-semibold text-red-700">{error}</span>}
  </label>
);

export const Pagination = ({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-6 flex items-center justify-center gap-3 text-sm">
      <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="font-semibold">Page {page} of {pages}</span>
      <button className="btn btn-secondary btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </div>
  );
};

export const Skeleton = ({ className = "" }: { className?: string }) => <div className={`animate-pulse rounded-2xl bg-ink/5 ${className}`} />;
