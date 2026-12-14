import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { dateShort } from "../../lib/format";
import { useToast } from "../../components/Toast";
import { ErrorBox, PageHeader, Pagination, Spinner } from "../../components/ui";

interface Row { id: number; name: string; email: string; role: string; is_active: boolean; created_at: string; purchases: number }
interface Page { items: Row[]; total: number; page: number; page_size: number }

export default function AdminUsers() {
  const toast = useToast();
  const [q, setQ] = useState(""); const [term, setTerm] = useState(""); const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null); const [error, setError] = useState("");

  useEffect(() => { const t = setTimeout(() => { setTerm(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const load = () => api.get<Page>("/api/admin/users", { q: term, page }).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [term, page]);

  const toggle = async (u: Row) => {
    try { await api.patch(`/api/admin/users/${u.id}`, { is_active: !u.is_active }); toast(u.is_active ? "User deactivated" : "User reactivated"); load(); } catch (e) { toast((e as Error).message, "error"); }
  };

  return (
    <>
      <PageHeader title="Users" text="Everyone with an account.">
        <input className="input w-64" placeholder="Search name or email" aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} />
      </PageHeader>
      {error && <ErrorBox message={error} />}
      {!data && !error && <Spinner />}
      {data && (<>
        <div className="table-wrap"><table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th>eBooks</th><th>Status</th><th /></tr></thead>
          <tbody>{data.items.map((u) => (
            <tr key={u.id}>
              <td className="font-semibold">{u.name}</td><td>{u.email}</td><td className="capitalize">{u.role}</td><td>{dateShort(u.created_at)}</td><td>{u.purchases}</td>
              <td><span className={`chip ${u.is_active ? "bg-mint-deep" : "bg-red-100"}`}>{u.is_active ? "Active" : "Deactivated"}</span></td>
              <td className="text-right">{u.role !== "admin" && <button onClick={() => toggle(u)} className="btn btn-secondary btn-sm">{u.is_active ? "Deactivate" : "Reactivate"}</button>}</td>
            </tr>))}</tbody>
        </table></div>
        {data.items.length === 0 && <p className="mt-4 text-muted">No users match.</p>}
        <Pagination page={data.page} pageSize={data.page_size} total={data.total} onChange={setPage} />
      </>)}
    </>
  );
}
