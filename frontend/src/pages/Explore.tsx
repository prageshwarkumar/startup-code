import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import { api } from "../lib/api";
import type { BookList, Category } from "../types";
import BookCard from "../components/BookCard";
import { Empty, ErrorBox, PageHeader, Pagination, Skeleton } from "../components/ui";

const PAGE_SIZE = 12;

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const sort = params.get("sort") ?? "newest";
  const page = Number(params.get("page") ?? 1) || 1;

  const [text, setText] = useState(q);
  const [cats, setCats] = useState<Category[]>([]);
  const [data, setData] = useState<BookList | null>(null);
  const [error, setError] = useState("");

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries({ page: "1", ...patch }).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };

  useEffect(() => { api.get<Category[]>("/api/categories").then(setCats).catch(() => {}); }, []);
  useEffect(() => setText(q), [q]);
  useEffect(() => {  // debounce typing -> URL
    if (text === q) return;
    const t = setTimeout(() => update({ q: text.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  useEffect(() => {
    let alive = true;
    setData(null); setError("");
    api.get<BookList>("/api/books", { q, category, sort, page, page_size: PAGE_SIZE })
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [q, category, sort, page]);

  const active = cats.find((c) => c.slug === category);

  return (
    <div className="container-x py-10">
      <PageHeader title={active ? active.name : "Explore eBooks"} text={active?.description || "Programming and software development eBooks, written to be used."} />

      <div className="mb-5 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by title or author" aria-label="Search eBooks" className="input pl-11 pr-10" />
          {text && <button aria-label="Clear search" onClick={() => { setText(""); update({ q: "" }); }} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-lavender"><X size={16} /></button>}
        </div>
        <select aria-label="Sort eBooks" value={sort} onChange={(e) => update({ sort: e.target.value })} className="input md:w-56">
          <option value="newest">Newest first</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
        </select>
      </div>

      <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        <button onClick={() => update({ category: "" })} aria-pressed={!category}
          className={`chip px-4 py-2 text-sm transition ${!category ? "bg-lavender-deep" : "bg-white border border-ink/15 hover:bg-lavender"}`}>All</button>
        {cats.map((c) => (
          <button key={c.id} onClick={() => update({ category: c.slug })} aria-pressed={category === c.slug}
            className={`chip px-4 py-2 text-sm transition ${category === c.slug ? "bg-lavender-deep" : "bg-white border border-ink/15 hover:bg-lavender"}`}>
            {c.name} <span className="ml-1.5 text-muted">{c.book_count}</span>
          </button>
        ))}
      </div>

      {error && <ErrorBox message={error} />}
      {!error && data === null && (
        <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4.6]" />)}</div>
      )}
      {data && data.items.length === 0 && (
        <Empty title="No eBooks found" text={q || category ? "Try a different search or clear the filters." : "No eBooks have been published yet."}
          to={q || category ? "/explore" : undefined} cta="Clear filters" />
      )}
      {data && data.items.length > 0 && (
        <>
          <p className="mb-4 text-sm text-muted" aria-live="polite">{data.total} {data.total === 1 ? "eBook" : "eBooks"}</p>
          <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">{data.items.map((b) => <BookCard key={b.id} book={b} />)}</div>
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onChange={(p) => update({ page: String(p) })} />
        </>
      )}
    </div>
  );
}
