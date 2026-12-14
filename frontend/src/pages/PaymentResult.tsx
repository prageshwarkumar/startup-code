import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { api } from "../lib/api";
import type { OrderRow } from "../types";
import { inr } from "../lib/format";
import { Spinner } from "../components/ui";

export function PaymentSuccess() {
  const [params] = useSearchParams();
  const id = params.get("order");
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (!id) { setGaveUp(true); return; }
    let alive = true, tries = 0;
    const tick = async () => {
      try {
        const o = await api.get<OrderRow>(`/api/orders/${id}`);
        if (!alive) return;
        setOrder(o);
        if (o.status === "paid") return;
      } catch { /* retry */ }
      if (++tries >= 6) { if (alive) setGaveUp(true); return; }
      setTimeout(tick, 2000);
    };
    tick();
    return () => { alive = false; };
  }, [id]);

  if (!order && !gaveUp) return <Spinner label="Confirming your payment" />;
  if (order?.status === "paid") {
    return (
      <Result icon={<CheckCircle2 size={44} />} tone="bg-mint" title="Payment confirmed" text={`${order.book.title} (${inr(order.amount_inr)}) is now in your library.`}>
        <Link to="/library" className="btn btn-primary">Go to My Library</Link>
        <Link to="/explore" className="btn btn-secondary">Keep browsing</Link>
      </Result>
    );
  }
  return (
    <Result icon={<Clock size={44} />} tone="bg-butter" title="Still confirming your payment" text="Your bank hasn't confirmed this payment yet. If money was deducted, the eBook will appear in My Library automatically within a few minutes.">
      <Link to="/library" className="btn btn-primary">Check My Library</Link>
      <Link to="/contact" className="btn btn-secondary">Contact support</Link>
    </Result>
  );
}

const reasons: Record<string, string> = {
  cancelled: "You closed the payment window before paying. You haven't been charged.",
  declined: "The payment was declined by your bank or payment method. Try again with another method.",
  verification: "We couldn't verify your payment. If money was deducted, the eBook will unlock automatically once the bank confirms it. Otherwise contact support with your order number.",
};

export function PaymentFailed() {
  const [params] = useSearchParams();
  const reason = params.get("reason") ?? "";
  const id = params.get("order");
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => { if (id) api.get<OrderRow>(`/api/orders/${id}`).then((o) => setSlug(o.book.slug)).catch(() => {}); }, [id]);

  return (
    <Result icon={<XCircle size={44} />} tone="bg-peach" title="Payment not completed" text={reasons[reason] ?? "Your payment didn't go through. You haven't been charged."}>
      {slug && <Link to={`/checkout/${slug}`} className="btn btn-primary">Try again</Link>}
      <Link to="/dashboard" className="btn btn-secondary">View my orders</Link>
      <Link to="/contact" className="btn btn-secondary">Contact support</Link>
    </Result>
  );
}

function Result({ icon, tone, title, text, children }: { icon: React.ReactNode; tone: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="container-x grid min-h-[60vh] place-items-center py-12">
      <div className="card max-w-lg space-y-4 p-8 text-center">
        <span className={`mx-auto grid h-20 w-20 place-items-center rounded-full ${tone}`}>{icon}</span>
        <h1 className="text-3xl">{title}</h1>
        <p className="text-muted">{text}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">{children}</div>
      </div>
    </div>
  );
}
