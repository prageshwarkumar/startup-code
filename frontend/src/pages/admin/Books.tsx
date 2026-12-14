import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, FileUp, ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { api, assetUrl } from "../../lib/api";
import { inr } from "../../lib/format";
import type { Book, Category } from "../../types";
import BookCover from "../../components/BookCover";
import { useToast } from "../../components/Toast";
import { ErrorBox, Field, PageHeader, Spinner } from "../../components/ui";

interface Form { title: string; author: string; description: string; category_id: string; price_inr: string; pages: string; language: string; level: string; published_on: string; is_featured: boolean }
const blank: Form = { title: "", author: "", description: "", category_id: "", price_inr: "", pages: "", language: "English", level: "beginner", published_on: "", is_featured: false };
const fromBook = (b: Book): Form => ({ title: b.title, author: b.author, description: b.description, category_id: String(b.category?.id ?? ""), price_inr: String(b.price_inr), pages: String(b.pages), language: b.language, level: b.level, published_on: b.published_on ?? "", is_featured: b.is_featured });

export default function AdminBooks() {
  const toast = useToast();
  const [books, setBooks] = useState<Book[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Book | "new" | null>(null);

  const load = () => api.get<Book[]>("/api/admin/books").then(setBooks).catch((e) => setError(e.message));
  useEffect(() => { load(); api.get<Category[]>("/api/admin/categories").then(setCats).catch(() => {}); }, []);

  const togglePublish = async (b: Book) => {
    try { await api.patch(`/api/admin/books/${b.id}`, { is_published: !b.is_published }); toast(b.is_published ? "Unpublished" : "Published"); load(); } catch (e) { toast((e as Error).message, "error"); }
  };
  const remove = async (b: Book) => {
    if (!window.confirm(`Delete "${b.title}" and its files? This cannot be undone.`)) return;
    try { await api.del(`/api/admin/books/${b.id}`); toast("eBook deleted"); load(); } catch (e) { toast((e as Error).message, "error"); }
  };

  return (
    <>
      <PageHeader title="eBooks" text="Add eBooks, upload their files and decide what is published.">
        <button onClick={() => setEditing("new")} className="btn btn-primary" disabled={cats.length === 0}><Plus size={16} /> New eBook</button>
      </PageHeader>
      {cats.length === 0 && <p className="mb-4 rounded-2xl bg-butter px-4 py-3 text-sm font-semibold">Add a category first, then you can create eBooks.</p>}
      {error && <ErrorBox message={error} />}
      {!books && !error && <Spinner />}
      {books && (
        <div className="table-wrap"><table>
          <thead><tr><th>eBook</th><th>Category</th><th>Price</th><th>PDF</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{books.map((b) => (
            <tr key={b.id}>
              <td><div className="flex items-center gap-3"><div className="w-10 shrink-0"><BookCover title={b.title} coverUrl={b.cover_url} size="sm" className="!rounded-md" /></div><div><p className="font-semibold">{b.title}</p><p className="text-xs text-muted">{b.author}</p></div></div></td>
              <td>{b.category?.name}</td><td className="font-bold">{inr(b.price_inr)}</td>
              <td>{b.has_pdf ? <span className="chip bg-mint-deep">Uploaded</span> : <span className="chip bg-red-100">Missing</span>}</td>
              <td><span className={`chip ${b.is_published ? "bg-mint-deep" : "bg-butter"}`}>{b.is_published ? "Published" : "Draft"}</span></td>
              <td className="whitespace-nowrap text-right">
                <button aria-label={b.is_published ? `Unpublish ${b.title}` : `Publish ${b.title}`} title={b.is_published ? "Unpublish" : "Publish"} onClick={() => togglePublish(b)} className="btn btn-secondary btn-sm mr-1">{b.is_published ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                <button aria-label={`Edit ${b.title}`} onClick={() => setEditing(b)} className="btn btn-secondary btn-sm mr-1"><Pencil size={14} /></button>
                <button aria-label={`Delete ${b.title}`} onClick={() => remove(b)} className="btn btn-danger btn-sm"><Trash2 size={14} /></button>
              </td>
            </tr>))}</tbody>
        </table></div>
      )}
      {books?.length === 0 && <p className="mt-4 text-muted">No eBooks yet. Create your first one.</p>}
      {editing && <Editor initial={editing === "new" ? null : editing} cats={cats} onClose={() => setEditing(null)} onChanged={load} />}
    </>
  );
}

function Editor({ initial, cats, onClose, onChanged }: { initial: Book | null; cats: Category[]; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [book, setBook] = useState<Book | null>(initial);
  const [f, setF] = useState<Form>(initial ? fromBook(initial) : { ...blank, category_id: String(cats[0]?.id ?? "") });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const pdfRef = useRef<HTMLInputElement>(null); const coverRef = useRef<HTMLInputElement>(null); const prevRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  const payload = () => ({ title: f.title, author: f.author, description: f.description, category_id: Number(f.category_id), price_inr: Number(f.price_inr), pages: Number(f.pages), language: f.language, level: f.level, published_on: f.published_on || null, is_featured: f.is_featured });

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy("save"); setError("");
    try {
      const saved = book ? await api.patch<Book>(`/api/admin/books/${book.id}`, payload()) : await api.post<Book>("/api/admin/books", payload());
      setBook(saved); onChanged(); toast(book ? "Changes saved" : "eBook created. Now upload its files.");
    } catch (err) { setError((err as Error).message); } finally { setBusy(""); }
  };

  const upload = async (kind: "pdf" | "cover" | "previews", files: FileList | null) => {
    if (!book || !files?.length) return;
    const form = new FormData();
    if (kind === "previews") Array.from(files).forEach((x) => form.append("files", x)); else form.append("file", files[0]);
    setBusy(kind); setError("");
    try { setBook(await api.upload<Book>(`/api/admin/books/${book.id}/${kind}`, form)); onChanged(); toast(kind === "pdf" ? "PDF uploaded" : kind === "cover" ? "Cover uploaded" : "Previews uploaded"); }
    catch (err) { setError((err as Error).message); } finally { setBusy(""); if (pdfRef.current) pdfRef.current.value = ""; if (coverRef.current) coverRef.current.value = ""; if (prevRef.current) prevRef.current.value = ""; }
  };
  const removePreview = async (i: number) => {
    if (!book) return;
    try { setBook(await api.del<Book>(`/api/admin/books/${book.id}/previews/${i}`)); onChanged(); } catch (err) { setError((err as Error).message); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={book ? "Edit eBook" : "New eBook"} className="fixed inset-0 z-50 flex justify-end bg-ink/20 backdrop-blur-sm">
      <div className="h-full w-full max-w-2xl overflow-y-auto bg-cream p-5 shadow-lift sm:p-8">
        <div className="mb-6 flex items-center justify-between"><h2 className="text-2xl">{book ? "Edit eBook" : "New eBook"}</h2><button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full hover:bg-lavender"><X /></button></div>
        {error && <div className="mb-4"><ErrorBox message={error} /></div>}

        <form onSubmit={save} className="space-y-4">
          <Field label="Title"><input className="input" value={f.title} onChange={set("title")} required minLength={2} maxLength={200} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Author"><input className="input" value={f.author} onChange={set("author")} required minLength={2} maxLength={120} /></Field>
            <Field label="Category"><select className="input" value={f.category_id} onChange={set("category_id")} required>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          </div>
          <Field label="Description"><textarea className="input min-h-32" value={f.description} onChange={set("description")} required minLength={10} maxLength={10000} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Price (INR)" hint="Minimum 1"><input className="input" type="number" min={1} max={100000} step="0.01" value={f.price_inr} onChange={set("price_inr")} required /></Field>
            <Field label="Pages"><input className="input" type="number" min={1} max={5000} value={f.pages} onChange={set("pages")} required /></Field>
            <Field label="Publication date"><input className="input" type="date" value={f.published_on} onChange={set("published_on")} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Language"><input className="input" value={f.language} onChange={set("language")} required minLength={2} maxLength={40} /></Field>
            <Field label="Skill level"><select className="input" value={f.level} onChange={set("level")}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></Field>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#CDB8FF]" checked={f.is_featured} onChange={set("is_featured")} /> Show on the home page as Featured</label>
          <button className="btn btn-primary" disabled={busy === "save"}>{busy === "save" ? "Saving" : book ? "Save changes" : "Create eBook"}</button>
        </form>

        {book ? (
          <div className="mt-8 space-y-6 border-t border-ink/10 pt-6">
            <h3 className="text-lg">Files</h3>
            <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div><p className="font-bold">PDF file (private)</p><p className="text-xs text-muted">{book.has_pdf ? "Uploaded. Uploading again replaces it. Max 50 MB." : "Required before you can publish. Max 50 MB."}</p></div>
              <input ref={pdfRef} type="file" accept="application/pdf" hidden onChange={(e) => upload("pdf", e.target.files)} />
              <button type="button" onClick={() => pdfRef.current?.click()} disabled={busy === "pdf"} className="btn btn-secondary btn-sm"><FileUp size={14} /> {busy === "pdf" ? "Uploading" : book.has_pdf ? "Replace PDF" : "Upload PDF"}</button>
            </div>
            <div className="card flex flex-wrap items-center gap-4 p-4">
              <div className="w-16"><BookCover title={book.title} coverUrl={book.cover_url} size="sm" /></div>
              <div className="flex-1"><p className="font-bold">Cover image</p><p className="text-xs text-muted">PNG, JPEG or WEBP, 3:4 works best. Max 5 MB.</p></div>
              <input ref={coverRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => upload("cover", e.target.files)} />
              <button type="button" onClick={() => coverRef.current?.click()} disabled={busy === "cover"} className="btn btn-secondary btn-sm"><ImagePlus size={14} /> {busy === "cover" ? "Uploading" : "Upload cover"}</button>
            </div>
            <div className="card p-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">Preview / sample pages</p><p className="text-xs text-muted">Up to 6 images shown on the eBook page.</p></div>
                <input ref={prevRef} type="file" multiple accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => upload("previews", e.target.files)} />
                <button type="button" onClick={() => prevRef.current?.click()} disabled={busy === "previews" || book.preview_urls.length >= 6} className="btn btn-secondary btn-sm"><ImagePlus size={14} /> {busy === "previews" ? "Uploading" : "Add previews"}</button></div>
              {book.preview_urls.length > 0 && <div className="mt-4 flex flex-wrap gap-3">{book.preview_urls.map((u, i) => (
                <div key={u} className="relative"><img src={assetUrl(u)!} alt={`Preview ${i + 1}`} className="h-24 rounded-xl border border-ink/10" />
                  <button type="button" aria-label={`Remove preview ${i + 1}`} onClick={() => removePreview(i)} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border border-ink/20 bg-white"><X size={12} /></button></div>))}</div>}
            </div>
            <p className="text-sm text-muted">Status: <b>{book.is_published ? "Published" : "Draft"}</b>. Use the eye button in the eBooks list to publish or unpublish.</p>
          </div>
        ) : <p className="mt-6 text-sm text-muted">After you create the eBook you can upload its PDF, cover and sample pages.</p>}
      </div>
    </div>
  );
}
