import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { Field, ErrorBox } from "../components/ui";

function Shell({ title, sub, children, footer }: { title: string; sub: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="container-x grid min-h-[70vh] place-items-center py-12">
      <div className="card w-full max-w-md p-7 sm:p-9">
        <h1 className="text-3xl">{title}</h1>
        <p className="mb-6 mt-2 text-sm text-muted">{sub}</p>
        {children}
        <p className="mt-6 text-center text-sm text-muted">{footer}</p>
      </div>
    </div>
  );
}

function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="input pr-12" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} required autoComplete={autoComplete} minLength={8} maxLength={72} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 hover:bg-lavender">
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

const dest = (state: unknown, role: string) => ((state as { from?: string } | null)?.from ?? (role === "admin" ? "/admin" : "/dashboard"));

export function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const { state } = useLocation();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={dest(state, user.role)} replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { const u = await login(email, password); nav(dest(state, u.role), { replace: true }); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Welcome back" sub="Log in to open your library and keep building." footer={<>New here? <Link to="/register" state={state} className="font-bold text-ink underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></Field>
        <Field label="Password"><PasswordInput value={password} onChange={setPassword} autoComplete="current-password" /></Field>
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Logging in" : "Log in"}</button>
      </form>
    </Shell>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const { state } = useLocation();
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={dest(state, user.role)} replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { const u = await register(name, email, password); nav(dest(state, u.role), { replace: true }); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Create your account" sub="Buy eBooks and keep them in your own library." footer={<>Already registered? <Link to="/login" state={state} className="font-bold text-ink underline">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Full name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" /></Field>
        <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></Field>
        <Field label="Password" hint="At least 8 characters, with a letter and a number."><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></Field>
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Creating account" : "Create account"}</button>
        <p className="text-center text-xs text-muted">By signing up you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
      </form>
    </Shell>
  );
}
