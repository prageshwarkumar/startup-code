import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import { cap, inr } from "../lib/format";
import { createCheckout, loadRazorpay, type RazorpaySuccess } from "../lib/razorpay";
import type { Book, OrderCreated } from "../types";
import BookCover from "../components/BookCover";
import { ErrorBox, Spinner } from "../components/ui";

export default function Checkout() {
  const { slug } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const settled = useRef(false);

  useEffect(() => { api.get<Book>(`/api/books/${slug}`).then(setBook).catch((e) => setError(e.message)); }, [slug]);

  if (error && !book) return <div className="container-x py-16"><ErrorBox message={error} /></div>;
  if (!book) return <Spinner />;
  if (book.owned) return <Navigate to="/library" replace />;

  const pay = async () => {
    setBusy(true); setError(""); settled.current = false;
    try {
      // 1. The server creates the order and decides the amount.
      const order = await api.post<OrderCreated>("/api/orders", { book_id: book.id });
      await loadRazorpay();
      let sawFailure = false;
      const goFailed = (reason: string) => { if (!settled.current) { settled.current = true; nav(`/payment/failed?order=${order.order_id}&reason=${reason}`, { replace: true }); } };

      const rzp = createCheckout({
        key: order.key_id, amount: order.amount, currency: order.currency, order_id: order.razorpay_order_id,
        name: "Startup Code", description: order.book_title, prefill: { name: order.prefill_name, email: order.prefill_email },
        theme: { color: "#CDB8FF" },
        // 2. Razorpay says "paid": we do NOT trust that. The server verifies the signature before unlocking anything.
        handler: async (resp: RazorpaySuccess) => {
          settled.current = true;
          try {
            await api.post("/api/payments/verify", resp);
            nav(`/payment/success?order=${order.order_id}`, { replace: true });
          } catch { nav(`/payment/failed?order=${order.order_id}&reason=verification`, { replace: true }); }
        },
        modal: {
          ondismiss: () => {
            if (settled.current) return;
            api.post("/api/payments/failed", { razorpay_order_id: order.razorpay_order_id, cancelled: !sawFailure }).catch(() => {});
            if (sawFailure) goFailed("declined"); else { settled.current = true; setBusy(false); nav(`/payment/failed?order=${order.order_id}&reason=cancelled`, { replace: true }); }
          },
        },
      });
      // A failed attempt keeps the Razorpay window open so the customer can retry with another method.
      rzp.on("payment.failed", () => { sawFailure = true; api.post("/api/payments/failed", { razorpay_order_id: order.razorpay_order_id, cancelled: false }).catch(() => {}); });
      rzp.open();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <div className="container-x py-10">
      <h1 className="mb-8 text-3xl sm:text-4xl">Checkout</h1>
      <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
        <section className="card flex gap-5 p-5 sm:p-6" aria-label="Order summary">
          <div className="w-28 shrink-0 sm:w-36"><BookCover title={book.title} coverUrl={book.cover_url} size="sm" /></div>
          <div className="min-w-0">
            <h2 className="text-xl leading-snug">{book.title}</h2>
            <p className="text-sm text-muted">by {book.author}</p>
            <p className="mt-3 text-sm text-muted">{cap(book.level)} · {book.pages} pages · {book.language}</p>
            <p className="mt-3 text-sm">PDF download, available in My Library right after payment is confirmed.</p>
          </div>
        </section>

        <aside className="card h-fit space-y-4 p-6">
          <div className="flex items-center justify-between"><span className="text-muted">eBook price</span><span className="font-bold">{inr(book.price_inr)}</span></div>
          <div className="flex items-center justify-between border-t border-ink/10 pt-4 text-lg"><span className="font-bold">Total</span><span className="text-2xl font-extrabold">{inr(book.price_inr)}</span></div>
          <p className="text-xs text-muted">Paying as {user?.name} ({user?.email})</p>
          {error && <ErrorBox message={error} />}
          <button onClick={pay} disabled={busy} className="btn btn-primary w-full py-3.5 text-base"><Lock size={16} /> {busy ? "Opening payment" : `Pay ${inr(book.price_inr)}`}</button>
          <p className="flex items-start gap-2 text-xs text-muted"><ShieldCheck size={16} className="mt-0.5 shrink-0" /> Payments are processed by Razorpay. We never see your card or UPI details.</p>
          <p className="text-xs text-muted">By paying you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/refund" className="underline">Refund Policy</Link>.</p>
        </aside>
      </div>
    </div>
  );
}
