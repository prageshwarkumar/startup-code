import { useEffect, useState } from "react";
import { BookOpen, Download, IndianRupee, Inbox, Users } from "lucide-react";
import { api } from "../../lib/api";
import { inr } from "../../lib/format";
import { ErrorBox, PageHeader, Spinner } from "../../components/ui";

interface Stats {
  revenue_inr: number; users: number; books: number; published_books: number; downloads: number; unread_messages: number;
  orders: Record<string, number>; revenue_last_30_days: { date: string; revenue_inr: number; orders: number }[]; top_books: { id: number; title: string; sales: number }[];
}

export default function Overview() {
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get<Stats>("/api/admin/stats").then(setS).catch((e) => setError(e.message)); }, []);
  if (error) return <ErrorBox message={error} />;
  if (!s) return <Spinner />;

  const cards = [
    { label: "Revenue", value: inr(s.revenue_inr), icon: IndianRupee, bg: "bg-mint" },
    { label: "Paid orders", value: s.orders.paid, icon: BookOpen, bg: "bg-lavender" },
    { label: "Registered users", value: s.users, icon: Users, bg: "bg-peach" },
    { label: "Published eBooks", value: `${s.published_books} / ${s.books}`, icon: BookOpen, bg: "bg-butter" },
    { label: "Downloads", value: s.downloads, icon: Download, bg: "bg-lavender" },
    { label: "Unread messages", value: s.unread_messages, icon: Inbox, bg: "bg-peach" },
  ];
  const max = Math.max(1, ...s.revenue_last_30_days.map((d) => d.revenue_inr));

  return (
    <>
      <PageHeader title="Overview" text="How the store is doing." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {cards.map(({ label, value, icon: Icon, bg }) => (
          <div key={label} className={`${bg} rounded-3xl border border-ink/10 p-5`}><Icon size={20} /><p className="mt-3 text-2xl font-extrabold sm:text-3xl">{value}</p><p className="text-sm font-semibold text-ink/75">{label}</p></div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-6" aria-label="Revenue, last 30 days">
          <h2 className="mb-4 text-lg">Revenue, last 30 days</h2>
          {s.revenue_last_30_days.length === 0 ? <p className="py-10 text-center text-sm text-muted">No paid orders in the last 30 days.</p> : (
            <div className="flex h-44 items-end gap-1.5">
              {s.revenue_last_30_days.map((d) => (
                <div key={d.date} className="group relative flex flex-1 flex-col justify-end">
                  <div className="min-h-1 rounded-t-lg bg-lavender-deep transition group-hover:bg-[#BFA5FF]" style={{ height: `${(d.revenue_inr / max) * 100}%` }} title={`${d.date}: ${inr(d.revenue_inr)} (${d.orders} orders)`} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="card p-6">
          <h2 className="mb-4 text-lg">Order status</h2>
          <ul className="space-y-2 text-sm">{Object.entries(s.orders).map(([k, v]) => <li key={k} className="flex justify-between"><span className="capitalize">{k === "created" ? "pending" : k}</span><b>{v}</b></li>)}</ul>
          <h2 className="mb-3 mt-6 text-lg">Best sellers</h2>
          {s.top_books.length === 0 ? <p className="text-sm text-muted">No sales yet.</p> : <ol className="space-y-2 text-sm">{s.top_books.map((b) => <li key={b.id} className="flex justify-between gap-3"><span className="truncate">{b.title}</span><b>{b.sales}</b></li>)}</ol>}
        </section>
      </div>
    </>
  );
}
