import { useEffect, useState, type FormEvent } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { api } from "../../lib/api";
import type { Category } from "../../types";
import { useToast } from "../../components/Toast";
import { ErrorBox, Field, PageHeader, Spinner } from "../../components/ui";

export default function AdminCategories() {
  const toast = useToast();
  const [cats, setCats] = useState<Category[] | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState(""); const [desc, setDesc] = useState("");
  const [edit, setEdit] = useState<{ id: number; name: string; description: string } | null>(null);

  const load = () => api.get<Category[]>("/api/admin/categories").then(setCats).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.post("/api/admin/categories", { name, description: desc || null }); setName(""); setDesc(""); toast("Category added"); load(); } catch (err) { toast((err as Error).message, "error"); }
  };
  const save = async () => {
    if (!edit) return;
    try { await api.patch(`/api/admin/categories/${edit.id}`, { name: edit.name, description: edit.description || null }); setEdit(null); toast("Category saved"); load(); } catch (err) { toast((err as Error).message, "error"); }
  };
  const remove = async (c: Category) => {
    if (!window.confirm(`Delete the category "${c.name}"?`)) return;
    try { await api.del(`/api/admin/categories/${c.id}`); toast("Category deleted"); load(); } catch (err) { toast((err as Error).message, "error"); }
  };

  return (
    <>
      <PageHeader title="Categories" text="Group eBooks so readers can browse by topic." />
      <form onSubmit={add} className="card mb-6 grid gap-4 p-5 md:grid-cols-[1fr_1.5fr_auto] md:items-end">
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} /></Field>
        <Field label="Description (optional)"><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} /></Field>
        <button className="btn btn-primary">Add category</button>
      </form>
      {error && <ErrorBox message={error} />}
      {!cats && !error && <Spinner />}
      {cats && (
        <div className="table-wrap"><table>
          <thead><tr><th>Name</th><th>Description</th><th>eBooks</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{cats.map((c) => edit?.id === c.id ? (
            <tr key={c.id}>
              <td><input aria-label="Category name" className="input py-2" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></td>
              <td><input aria-label="Description" className="input py-2" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></td>
              <td>{c.book_count}</td>
              <td className="text-right"><button aria-label="Save" onClick={save} className="btn btn-soft btn-sm mr-1"><Check size={14} /></button><button aria-label="Cancel" onClick={() => setEdit(null)} className="btn btn-secondary btn-sm"><X size={14} /></button></td>
            </tr>
          ) : (
            <tr key={c.id}>
              <td className="font-semibold">{c.name}</td><td className="text-muted">{c.description}</td><td>{c.book_count}</td>
              <td className="text-right whitespace-nowrap">
                <button aria-label={`Edit ${c.name}`} onClick={() => setEdit({ id: c.id, name: c.name, description: c.description ?? "" })} className="btn btn-secondary btn-sm mr-1"><Pencil size={14} /></button>
                <button aria-label={`Delete ${c.name}`} onClick={() => remove(c)} className="btn btn-danger btn-sm"><Trash2 size={14} /></button>
              </td>
            </tr>))}
          </tbody>
        </table></div>
      )}
    </>
  );
}
