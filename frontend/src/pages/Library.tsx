import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { api, downloadBook } from "../lib/api";
import { dateShort } from "../lib/format";
import type { LibraryItem } from "../types";
import BookCover from "../components/BookCover";
import { useToast } from "../components/Toast";
import { Empty, ErrorBox, PageHeader, Spinner } from "../components/ui";

export default function Library() {
  const toast = useToast();
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => { api.get<LibraryItem[]>("/api/purchases/library").then(setItems).catch((e) => setError(e.message)); }, []);

  const get = async (id: number) => {
    setBusy(id);
    try { await downloadBook(id); toast("Your download is starting"); } catch (e) { toast((e as Error).message, "error"); } finally { setBusy(null); }
  };

  return (
    <div className="container-x py-10">
      <PageHeader title="My Library" text="eBooks you own. Download them whenever you like." />
      {error && <ErrorBox message={error} />}
      {items === null && !error && <Spinner />}
      {items && items.length === 0 && <Empty title="Your library is empty" text="eBooks you buy will appear here right after payment is confirmed." to="/explore" cta="Explore eBooks" />}
      {items && items.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
          {items.map(({ book, purchased_at }) => (
            <div key={book.id} className="card flex flex-col p-3">
              <Link to={`/books/${book.slug}`} aria-label={book.title}><BookCover title={book.title} coverUrl={book.cover_url} /></Link>
              <div className="flex flex-1 flex-col gap-1 px-1.5 pb-1.5 pt-4">
                <h3 className="line-clamp-2 text-base leading-snug">{book.title}</h3>
                <p className="text-sm text-muted">{book.author}</p>
                <p className="text-xs text-muted">Purchased {dateShort(purchased_at)}</p>
                <button onClick={() => get(book.id)} disabled={busy === book.id} className="btn btn-primary btn-sm mt-3"><Download size={14} /> {busy === book.id ? "Preparing" : "Download PDF"}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
