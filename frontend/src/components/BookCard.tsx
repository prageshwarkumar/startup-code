import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import type { Book } from "../types";
import { cap, inr } from "../lib/format";
import BookCover from "./BookCover";

export default function BookCard({ book }: { book: Book }) {
  return (
    <Link to={`/books/${book.slug}`} className="card group flex h-full flex-col p-3 transition duration-300 hover:-translate-y-1 hover:shadow-lift">
      <div className="relative">
        <BookCover title={book.title} coverUrl={book.cover_url} className="transition duration-300 group-hover:scale-[1.015]" />
        {book.owned && (
          <span className="chip absolute left-2 top-2 gap-1 bg-mint-deep"><Check size={12} /> In your library</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-1.5 pb-1.5 pt-4">
        {book.category && <span className="chip w-fit bg-lavender">{book.category.name}</span>}
        <h3 className="line-clamp-2 text-base leading-snug">{book.title}</h3>
        <p className="text-sm text-muted">{book.author}</p>
        <div className="mt-auto flex items-center justify-between pt-3">
          <span className="text-lg font-extrabold">{inr(book.price_inr)}</span>
          <span className="text-xs font-semibold text-muted">{cap(book.level)} · {book.pages} pages</span>
        </div>
      </div>
    </Link>
  );
}
