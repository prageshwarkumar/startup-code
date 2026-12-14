import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Library, Receipt } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import { dateShort, inr } from "../lib/format";
import type { LibraryItem, OrderRow, TokenOut, User } from "../types";
import { useToast } from "../components/Toast";
import { ErrorBox, Field, PageHeader, Spinner } from "../components/ui";

const statusStyle: Record<string, string> = { paid: "bg-mint-deep", created: "bg-butter", failed: "bg-red-100", cancelled: "bg-ink/10" };

export default function Dashboard() {
  const { user, setUser, setSession } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [owned, setOwned] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState(user?.name ?? "");
  const [pw, setPw] = useState({ current: "", next: "" });
  const [busy, setBusy] = useState("");

  useEffect(() => {
    Promise.all([api.get<OrderRow[]>("/api/orders"), api.get<LibraryItem[]>("/api/purchases/library")])
      .then(([o, l]) => { setOrders(o); setOwned(l.length); }).catch((e) => setError(e.message));
  }, []);

  const saveName = async (e: FormEvent) => {
    e.preventDefault(); setBusy("name");
    try { setUser(await api.patch<User>("/api/users/me", { name })); toast("Profile saved"); } catch (err) { toast((err as Error).message, "error"); } finally { setBusy(""); }
  };
  const savePw = async (e: FormEvent) => {
    e.preventDefault(); setBusy("pw");
    try {
      setSession(await api.post<TokenOut>("/api/users/me/password", { current_password: pw.current, new_password: pw.next }));
      setPw({ current: "", next: "" }); toast("Password changed. Other devices were signed out.");
    } catch (err) { toast((err as Error).message, "error"); } finally { setBusy(""); }
  };

  return (
    <div className="container-x py-10">
      <PageHeader title={`Hi, ${user?.name.split(" ")[0]}`} text="Your orders and account settings." />
      {error && <ErrorBox message={error} />}

      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <Link to="/library" className="flex items-center gap-4 rounded-3xl border border-ink/10 bg-mint p-6 transition hover:-translate-y-1 hover:shadow-lift">
          <Library size={28} /><div><p className="text-3xl font-extrabold">{owned ?? "-"}</p><p className="text-sm font-semibold">eBooks in My Library</p></div>
        </Link>
        <Link to="/explore" className="flex items-center gap-4 rounded-3xl border border-ink/10 bg-lavender p-6 transition hover:-translate-y-1 hover:shadow-lift">
          <Receipt size={28} /><div><p className="text-3xl font-extrabold">{orders ? orders.filter((o) => o.status === "paid").length : "-"}</p><p className="text-sm font-semibold">Completed orders</p></div>
        </Link>
      </div>

      <h2 className="mb-3 text-xl">Order history</h2>
      {orders === null && !error ? <Spinner /> : orders && orders.length === 0 ? (
        <p className="card p-6 text-muted">You haven't ordered anything yet. <Link to="/explore" className="font-bold text-ink underline">Explore eBooks</Link></p>
      ) : orders && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>eBook</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.id}>
                <td><Link className="font-semibold hover:underline" to={`/books/${o.book.slug}`}>{o.book.title}</Link></td>
                <td>{dateShort(o.created_at)}</td><td>{inr(o.amount_inr)}</td>
                <td><span className={`chip capitalize ${statusStyle[o.status]}`}>{o.status === "created" ? "pending" : o.status}</span></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <form onSubmit={saveName} className="card space-y-4 p-6">
          <h2 className="text-xl">Profile</h2>
          <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} /></Field>
          <Field label="Email"><input className="input bg-cream" value={user?.email} disabled /></Field>
          <button className="btn btn-primary btn-sm" disabled={busy === "name"}>Save profile</button>
        </form>
        <form onSubmit={savePw} className="card space-y-4 p-6">
          <h2 className="text-xl">Change password</h2>
          <Field label="Current password"><input className="input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></Field>
          <Field label="New password" hint="At least 8 characters, with a letter and a number."><input className="input" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required minLength={8} maxLength={72} /></Field>
          <button className="btn btn-primary btn-sm" disabled={busy === "pw"}>Change password</button>
        </form>
      </div>
    </div>
  );
}
