import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Mail } from "lucide-react";
import { api } from "../lib/api";
import { supportEmail } from "../lib/config";
import { ErrorBox, Field, PageHeader } from "../components/ui";

/* ------------------------------------------------------------- About */
export function About() {
  return (
    <div className="container-x max-w-3xl py-12">
      <PageHeader title="About Startup Code" text="A small store for programming eBooks that are meant to be used." />
      <div className="space-y-6 leading-relaxed text-ink/85">
        <p>Startup Code sells programming and software development eBooks, and nothing else. Every title is chosen to help a developer build something real: a working API, a database that holds up, a React app that ships.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl border border-ink/10 bg-mint p-6"><h2 className="mb-1 text-lg">What we sell</h2><p className="text-sm">PDF eBooks on Python, Java, C and C++, web development, JavaScript, React, backend development, databases, algorithms and software engineering practice.</p></div>
          <div className="rounded-3xl border border-ink/10 bg-peach p-6"><h2 className="mb-1 text-lg">How it works</h2><p className="text-sm">Create an account, pay securely through Razorpay, and download from My Library. Your purchases stay on your account.</p></div>
        </div>
        <p>Have a question, a topic you'd like to see covered, or a problem with an order? <Link to="/contact" className="font-bold text-ink underline">Contact us</Link>.</p>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Contact */
export function Contact() {
  const [f, setF] = useState({ name: "", email: "", subject: "", message: "" });
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setState("busy"); setError("");
    try { await api.post("/api/contact", f); setState("done"); } catch (err) { setError((err as Error).message); setState("idle"); }
  };

  return (
    <div className="container-x max-w-2xl py-12">
      <PageHeader title="Contact us" text="Ask about an order, a book, or anything else. We read every message." />
      {supportEmail && <p className="mb-6 flex items-center gap-2 text-sm"><Mail size={16} /> Or email <a className="font-bold underline" href={`mailto:${supportEmail}`}>{supportEmail}</a></p>}
      {state === "done" ? (
        <div className="card flex items-start gap-3 bg-mint p-6"><CheckCircle2 className="mt-0.5 shrink-0" /><div><h2 className="text-lg">Message sent</h2><p className="text-sm">Thanks for writing. We'll reply to {f.email} as soon as we can.</p></div></div>
      ) : (
        <form onSubmit={submit} className="card space-y-4 p-6 sm:p-8">
          {error && <ErrorBox message={error} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name"><input className="input" value={f.name} onChange={set("name")} required minLength={2} maxLength={120} autoComplete="name" /></Field>
            <Field label="Email"><input className="input" type="email" value={f.email} onChange={set("email")} required autoComplete="email" /></Field>
          </div>
          <Field label="Subject"><input className="input" value={f.subject} onChange={set("subject")} required minLength={3} maxLength={150} /></Field>
          <Field label="Message" hint="Include your order number if this is about a payment."><textarea className="input min-h-36" value={f.message} onChange={set("message")} required minLength={10} maxLength={5000} /></Field>
          <button className="btn btn-primary" disabled={state === "busy"}>{state === "busy" ? "Sending" : "Send message"}</button>
        </form>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- Legal */
function Legal({ title, updated, sections }: { title: string; updated: string; sections: [string, string[]][] }) {
  return (
    <div className="container-x max-w-3xl py-12">
      <PageHeader title={title} text={`Last updated: ${updated}`} />
      <div className="space-y-8">
        {sections.map(([h, paras]) => (
          <section key={h}>
            <h2 className="mb-2 text-xl">{h}</h2>
            <div className="space-y-3 leading-relaxed text-ink/85">{paras.map((p) => <p key={p}>{p}</p>)}</div>
          </section>
        ))}
      </div>
      <p className="mt-10 text-sm text-muted">Questions about this page? <Link to="/contact" className="font-bold text-ink underline">Contact us</Link>.</p>
    </div>
  );
}
const UPDATED = "December 2026";

export const Privacy = () => (
  <Legal title="Privacy Policy" updated={UPDATED} sections={[
    ["What we collect", ["When you create an account we store your name, email address and a securely hashed password (we cannot read your password). When you buy an eBook we store the order, the amount, the payment status and the Razorpay order and payment identifiers.", "If you write to us through the Contact page we store your name, email and message so we can reply. When you download an eBook we log the download with your IP address and browser details to detect misuse."]],
    ["Payments", ["Payments are handled by Razorpay. Your card, UPI or bank details are entered on Razorpay's secure window and never reach our servers. Razorpay's own privacy policy applies to the data you give them."]],
    ["How we use your data", ["We use your data to run your account, deliver the eBooks you buy, process and verify payments, answer your messages, prevent fraud and unauthorised downloads, and meet legal obligations. We do not sell your personal data."]],
    ["Sharing", ["We share data only with service providers needed to run the store (for example our hosting provider and Razorpay) and when the law requires it."]],
    ["Storage and security", ["Purchased files are kept in private storage and are only released through short-lived links to people who own the eBook. We use HTTPS, hashed passwords and signed tokens, but no system is perfectly secure."]],
    ["Your choices", ["You can update your name and password from your dashboard. To ask for a copy of your data or for your account to be deleted, contact us. Some order records may need to be kept for accounting and legal reasons."]],
    ["Changes", ["If we change this policy we will update the date at the top of this page."]],
  ]} />
);

export const Terms = () => (
  <Legal title="Terms and Conditions" updated={UPDATED} sections={[
    ["Using Startup Code", ["By creating an account or buying an eBook you agree to these terms. You must provide accurate information and keep your password private. You are responsible for activity on your account."]],
    ["What you are buying", ["An eBook purchase gives you a personal, non-transferable licence to download and read the PDF for your own learning. The copyright stays with the author and Startup Code."]],
    ["What you may not do", ["You may not share, resell, upload, publicly post or otherwise distribute the eBooks, remove any notices from them, or try to get around our access controls. We may suspend accounts that do."]],
    ["Pricing and payment", ["Prices are in Indian Rupees (INR). Payment is processed by Razorpay. An eBook is unlocked only after your payment has been verified by our server."]],
    ["Availability", ["We try to keep the store available but cannot promise it will always be uninterrupted. We may change or remove eBooks from sale. eBooks you have already bought remain in your library."]],
    ["Liability", ["The eBooks are provided for educational purposes. To the extent the law allows, Startup Code is not liable for losses arising from how you use the content."]],
    ["Refunds", ["Please read our Refund Policy, which forms part of these terms."]],
  ]} />
);

export const Refund = () => (
  <Legal title="Refund Policy" updated={UPDATED} sections={[
    ["Digital products", ["Because eBooks are delivered instantly as downloadable files, purchases are generally final once the eBook has been unlocked in your library."]],
    ["When we will refund you", ["You were charged but the eBook did not unlock in My Library and we cannot fix it.", "You were charged twice for the same eBook.", "The file is corrupted or is clearly not the eBook that was described, and we cannot replace it."]],
    ["How to ask", ["Use the Contact page within 7 days of the purchase and include your order number and the email on your account. We will review it and reply."]],
    ["How refunds are paid", ["Approved refunds go back to the original payment method through Razorpay. Your bank may take several business days to show it."]],
    ["Failed payments", ["If a payment fails or you close the payment window, the eBook is not unlocked. If money was deducted anyway, it is normally returned automatically by your bank or Razorpay. If it is not, contact us."]],
  ]} />
);

export function NotFound() {
  return (
    <div className="container-x grid min-h-[50vh] place-items-center py-16 text-center">
      <div>
        <p className="text-6xl font-extrabold">404</p>
        <h1 className="mt-2 text-2xl">That page doesn't exist</h1>
        <p className="mt-2 text-muted">The link may be old or mistyped.</p>
        <div className="mt-6 flex justify-center gap-3"><Link to="/" className="btn btn-primary">Go home</Link><Link to="/explore" className="btn btn-secondary">Explore eBooks</Link></div>
      </div>
    </div>
  );
}
