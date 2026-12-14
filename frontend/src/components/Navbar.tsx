import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import type { Category } from "../types";
import Logo from "./Logo";

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-4 py-2 text-sm font-semibold transition hover:bg-lavender ${isActive ? "bg-lavender" : ""}`;

export default function Navbar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [cats, setCats] = useState<Category[]>([]);
  const catRef = useRef<HTMLDivElement>(null);

  useEffect(() => { api.get<Category[]>("/api/categories").then(setCats).catch(() => {}); }, []);
  useEffect(() => { setOpen(false); setCatOpen(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (catRef.current && !catRef.current.contains(e.target as Node)) setCatOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setCatOpen(false); setOpen(false); } };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, []);

  const doLogout = async () => { await logout(); nav("/"); };

  const categoriesMenu = (
    <div ref={catRef} className="relative">
      <button aria-expanded={catOpen} aria-haspopup="true" onClick={() => setCatOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold transition hover:bg-lavender">
        Categories <ChevronDown size={14} className={`transition ${catOpen ? "rotate-180" : ""}`} />
      </button>
      {catOpen && (
        <div className="card absolute left-0 top-full z-50 mt-2 max-h-80 w-64 overflow-auto p-2">
          {cats.length === 0 && <p className="px-3 py-2 text-sm text-muted">No categories yet.</p>}
          {cats.map((c) => (
            <Link key={c.id} to={`/explore?category=${c.slug}`} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold hover:bg-lavender">
              {c.name}<span className="text-xs text-muted">{c.book_count}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-cream/90 backdrop-blur">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          <NavLink to="/" end className={link}>Home</NavLink>
          <NavLink to="/explore" className={link}>Explore Books</NavLink>
          {categoriesMenu}
          <NavLink to="/about" className={link}>About</NavLink>
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <>
              <Link to={user.role === "admin" ? "/admin" : "/dashboard"} className="btn btn-secondary btn-sm">{user.role === "admin" ? "Admin" : "Dashboard"}</Link>
              <Link to="/library" className="btn btn-soft btn-sm">My Library</Link>
              <button onClick={doLogout} aria-label="Log out" className="grid h-9 w-9 place-items-center rounded-full hover:bg-lavender"><LogOut size={16} /></button>
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-full px-4 py-2 text-sm font-semibold hover:bg-lavender">Login</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Get Started</Link>
            </>
          )}
        </div>
        <button className="grid h-10 w-10 place-items-center rounded-full hover:bg-lavender lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <div className="container-x space-y-1 border-t border-ink/10 pb-5 pt-3 lg:hidden">
          <NavLink to="/" end className={link}>Home</NavLink>
          <NavLink to="/explore" className={link}>Explore Books</NavLink>
          <p className="px-4 pt-2 text-xs font-bold text-muted">Categories</p>
          <div className="flex flex-wrap gap-2 px-4 pb-2">
            {cats.map((c) => <Link key={c.id} to={`/explore?category=${c.slug}`} className="chip bg-lavender">{c.name}</Link>)}
          </div>
          <NavLink to="/about" className={link}>About</NavLink>
          <div className="flex flex-wrap gap-2 px-1 pt-3">
            {user ? (
              <>
                <Link to={user.role === "admin" ? "/admin" : "/dashboard"} className="btn btn-secondary btn-sm">{user.role === "admin" ? "Admin" : "Dashboard"}</Link>
                <Link to="/library" className="btn btn-soft btn-sm">My Library</Link>
                <button onClick={doLogout} className="btn btn-secondary btn-sm">Log out</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary btn-sm">Login</Link>
                <Link to="/register" className="btn btn-primary btn-sm">Get Started</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
