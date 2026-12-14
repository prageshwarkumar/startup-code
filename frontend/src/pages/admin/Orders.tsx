import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { dateTime, inr } from "../../lib/format";
import { ErrorBox, PageHeader, Pagination, Spinner } from "../../components/ui";

interface Row {
  id: number; razorpay_order_id: string; status: string; amount_inr: number; created_at: string; paid_at?: string | null;
  user: { name: string; email: string }; book: { title: string }; payments: { razorpay_payment_id: string; status: string; method?: string | null; error?: string | null }[];
}
interface Page { items: Row[]; total: number; page: number; page_size: number }
const tone: Record<string, string> = { paid: "bg-mint-deep", created: "bg-butter", failed: "bg-red-100", cancelled: "bg-ink/10" };

export default function AdminOrders() {
  const [status, setStatus] = useState(""); const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null); const [error, setError] = useState("");
  useEffect(() => { setData(null); api.get<Page>("/api/admin/orders", { status, page }).then(setData).catch((e) => setError(e.message)); }, [status, page]);

  return (
    <>
      <PageHeader title="Orders and payments" text="Every checkout attempt and its payment status.">
        <select className="input w-48" aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option><option value="paid">Paid</option><option value="created">Pending</option><option value="failed">Failed</option><option value="cancelled">Cancelled</option>
        </select>
      </PageHeader>
      {error && <ErrorBox message={error} />}
      {!data && !error && <Spinner />}
      {data && (<>
        <div className="table-wrap"><table>
          <thead><tr><th>Order</th><th>Customer</th><th>eBook</th><th>Amount</th><th>Status</th><th>Payment</th><th>Date</th></tr></thead>
          <tbody>{data.items.map((o) => (
            <tr key={o.id}>
              <td className="font-mono text-xs">{o.razorpay_order_id}</td>
              <td><span className="font-semibold">{o.user.name}</span><br /><span className="text-xs text-muted">{o.user.email}</span></td>
              <td>{o.book.title}</td><td className="font-bold">{inr(o.amount_inr)}</td>
              <td><span className={`chip ${tone[o.status]}`}>{o.status === "created" ? "pending" : o.status}</span></td>
              <td className="text-xs">{o.payments.length === 0 ? <span className="text-muted">None</span> : o.payments.map((p) => <div key={p.razorpay_payment_id}><span className="font-mono">{p.razorpay_payment_id}</span> · {p.status}{p.method ? ` · ${p.method}` : ""}{p.error ? ` · ${p.error}` : ""}</div>)}</td>
              <td className="whitespace-nowrap text-xs">{dateTime(o.paid_at ?? o.created_at)}</td>
            </tr>))}</tbody>
        </table></div>
        {data.items.length === 0 && <p className="mt-4 text-muted">No orders yet.</p>}
        <Pagination page={data.page} pageSize={data.page_size} total={data.total} onChange={setPage} />
      </>)}
    </>
  );
}
