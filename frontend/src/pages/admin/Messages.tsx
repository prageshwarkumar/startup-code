import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { dateTime } from "../../lib/format";
import { ErrorBox, PageHeader, Spinner } from "../../components/ui";

interface Msg { id: number; name: string; email: string; subject: string; message: string; is_read: boolean; created_at: string }

export default function AdminMessages() {
  const [items, setItems] = useState<Msg[] | null>(null); const [error, setError] = useState("");
  useEffect(() => { api.get<Msg[]>("/api/admin/messages").then(setItems).catch((e) => setError(e.message)); }, []);
  const read = async (m: Msg) => { try { await api.post(`/api/admin/messages/${m.id}/read`); setItems((s) => s!.map((x) => (x.id === m.id ? { ...x, is_read: true } : x))); } catch (e) { setError((e as Error).message); } };

  return (
    <>
      <PageHeader title="Messages" text="Sent from the Contact page." />
      {error && <ErrorBox message={error} />}
      {!items && !error && <Spinner />}
      {items?.length === 0 && <p className="text-muted">No messages yet.</p>}
      <div className="space-y-3">{items?.map((m) => (
        <article key={m.id} className={`card p-5 ${m.is_read ? "" : "border-lavender-deep bg-lavender/40"}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="text-base">{m.subject}</h2><p className="text-sm text-muted">{m.name} · <a className="underline" href={`mailto:${m.email}`}>{m.email}</a> · {dateTime(m.created_at)}</p></div>
            {!m.is_read && <button onClick={() => read(m)} className="btn btn-secondary btn-sm">Mark as read</button>}
          </div>
          <p className="mt-3 whitespace-pre-line text-sm">{m.message}</p>
        </article>))}
      </div>
    </>
  );
}
