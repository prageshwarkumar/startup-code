import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookOpen, Calendar, Download, FileText, Gauge, Globe2, Library, ShoppingBag, Tag } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { api, assetUrl, downloadBook } from "../lib/api";
import { cap, dateShort, inr } from "../lib/format";
import type { Book } from "../types";
import BookCover from "../components/BookCover";
import { useToast } from "../components/Toast";
import { Empty, ErrorBox, Spinner } from "../components/ui";

export default function BookDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setBook(null); setError(null);
    api.get<Book>(`/api/books/${slug}`).then((b) => alive && setBook(b)).catch((e) => alive && setError({ status: e.status, message: e.message }));
    return () => { alive = false; };
    // re-fetch on login/logout so "owned" is accurate
  }, [slug, user?.id]);

  if (error) return <div className="container-x py-16">{error.status === 404 ? <Empty title="We couldn't find that eBook" text="It may have been removed or isn't published yet." to="/explore" cta="Explore eBooks" /> : <ErrorBox message={error.message} />}</div>;
  if (!book) return <Spinner />;

  const buy = () => (user ? nav(`/checkout/${book.slug}`) : nav("/login", { state: { from: `/checkout/${book.slug}` } }));
  const download = async () => {
    setBusy(true);
    try { await downloadBook(book.id); toast("Your download is starting"); } catch (e) { toast((e as Error).message, "error"); } finally { setBusy(false); }
  };

  const facts = [
    { icon: FileText, label: "Pages", value: String(book.pages) },
    { icon: Globe2, label: "Language", value: book.language },
    { icon: Gauge, label: "Level", value: cap(book.level) },
    ...(book.published_on ? [{ icon: Calendar, label: "Published", value: dateShort(book.published_on) }] : []),
    ...(book.category ? [{ icon: Tag, label: "Category", value: book.category.name }] : []),
  ];

  return (
    <div className="container-x py-10">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted">
        <Link to="/explore" className="hover:underline">Explore</Link>
        {book.category && <> / <Link to={`/explore?category=${book.category.slug}`} className="hover:underline">{book.category.name}</Link></>}
      </nav>

      <div className="grid gap-10 md:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="mx-auto w-full max-w-xs md:max-w-none">
          <div className="shadow-lift rounded-2xl"><BookCover title={book.title} coverUrl={book.cover_url} size="lg" /></div>
        </div>

        <div>
          <h1 className="text-4xl leading-tight">{book.title}</h1>
          <p className="mt-2 text-lg text-muted">by {book.author}</p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <span className="text-4xl font-extrabold">{inr(book.price_inr)}</span>
            {book.owned ? (
              <>
                <button onClick={download} disabled={busy} className="btn btn-primary"><Download size={18} /> {busy ? "Preparing" : "Download PDF"}</button>
                <Link to="/library" className="btn btn-secondary"><Library size={18} /> Open My Library</Link>
              </>
            ) : (
              <button onClick={buy} className="btn btn-primary px-8 py-3.5 text-base"><ShoppingBag size={18} /> {user ? "Buy now" : "Log in to buy"}</button>
            )}
          </div>
          {book.owned && <p className="mt-3 text-sm font-semibold text-muted">You own this eBook.</p>}

          <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {facts.map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border border-ink/10 bg-white p-3.5">
                <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Icon size={14} /> {label}</dt>
                <dd className="mt-1 font-bold">{value}</dd>
              </div>
            ))}
          </dl>

          <h2 className="mb-2 mt-10 text-xl">About this eBook</h2>
          <p className="max-w-prose whitespace-pre-line leading-relaxed text-ink/85">{book.description}</p>
        </div>
      </div>

      {book.preview_urls.length > 0 && (
        <section className="mt-14" aria-labelledby="samples">
          <h2 id="samples" className="mb-4 flex items-center gap-2 text-2xl"><BookOpen /> Sample pages</h2>
          <div className="flex gap-4 overflow-x-auto pb-3">
            {book.preview_urls.map((u, i) => (
              <button key={u} onClick={() => setPreview(u)} className="shrink-0 overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-soft transition hover:-translate-y-1" aria-label={`Open sample page ${i + 1}`}>
                <img src={assetUrl(u)!} alt={`Sample page ${i + 1} of ${book.title}`} loading="lazy" className="h-64 w-auto" />
              </button>
            ))}
          </div>
        </section>
      )}

      {preview && (
        <div role="dialog" aria-modal="true" aria-label="Sample page" onClick={() => setPreview(null)} onKeyDown={(e) => e.key === "Escape" && setPreview(null)}
          className="fixed inset-0 z-[60] grid place-items-center bg-cream/90 p-4 backdrop-blur">
          <img src={assetUrl(preview)!} alt="Sample page enlarged" className="max-h-[88vh] max-w-full rounded-2xl border border-ink/10 shadow-lift" />
          <button className="btn btn-secondary btn-sm absolute right-4 top-4" autoFocus>Close</button>
        </div>
      )}
    </div>
  );
}
