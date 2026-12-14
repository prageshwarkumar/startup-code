import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { BadgeCheck, BookOpenCheck, Download, Library, Lock, Search, ShieldCheck, Zap } from "lucide-react";
import { api } from "../lib/api";
import { pastelAt } from "../lib/format";
import type { Book, BookList, Category } from "../types";
import BookCard from "../components/BookCard";
import BookCover from "../components/BookCover";
import { Empty, ErrorBox, Skeleton } from "../components/ui";

/* ---------------------------------------------------------------- hero */
const heroBooks = [
  { label: "Python", cls: "left-[2%] top-[14%] w-[34%] -rotate-6", delay: 0.15, drift: 10 },
  { label: "React", cls: "left-[30%] top-[2%] w-[36%] rotate-3", delay: 0.3, drift: 14 },
  { label: "SQL", cls: "right-[2%] top-[20%] w-[33%] rotate-6", delay: 0.45, drift: 9 },
  { label: "Java", cls: "left-[18%] bottom-[2%] w-[34%] rotate-[-2deg]", delay: 0.6, drift: 12 },
];
const snippets = [
  { t: "</>", cls: "left-[58%] bottom-[10%] bg-butter", delay: 0.8 },
  { t: "{ }", cls: "left-[0%] top-[2%] bg-mint", delay: 0.9 },
  { t: "git", cls: "right-[4%] bottom-[34%] bg-peach", delay: 1.0 },
];

function HeroArt() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden className="relative mx-auto aspect-[1/0.95] w-full max-w-[34rem]">
      <div className="absolute inset-[6%] rounded-[3rem] bg-lavender/70" />
      <div className="absolute -right-2 top-4 h-24 w-24 rounded-full bg-butter" />
      <div className="absolute -left-3 bottom-10 h-16 w-16 rounded-full bg-mint" />
      {heroBooks.map((b) => (
        <motion.div key={b.label} className={`absolute ${b.cls}`}
          initial={reduce ? false : { opacity: 0, y: 40, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: reduce ? 0 : b.delay, type: "spring", stiffness: 90, damping: 14 }}>
          <motion.div animate={reduce ? undefined : { y: [0, -b.drift, 0] }} transition={{ duration: 5 + b.drift / 4, repeat: Infinity, ease: "easeInOut" }}
            className="shadow-lift">
            <BookCover title={b.label} label={b.label} size="md" />
          </motion.div>
        </motion.div>
      ))}
      {snippets.map((s) => (
        <motion.span key={s.t} initial={reduce ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reduce ? 0 : s.delay, type: "spring" }}
          className={`absolute grid h-12 min-w-12 place-items-center rounded-2xl px-3 font-mono text-sm font-bold shadow-soft ${s.cls}`}>{s.t}</motion.span>
      ))}
    </div>
  );
}

function Hero() {
  return (
    <section className="container-x grid items-center gap-10 pb-10 pt-10 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
      <div>
        <h1 className="text-5xl leading-[1.05] sm:text-6xl lg:text-7xl">Upgrade Your Coding Skills.</h1>
        <p className="mt-6 max-w-lg text-lg text-muted">Practical programming eBooks for developers who want to build more.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/explore" className="btn btn-primary px-7 py-3.5 text-base">Explore eBooks</Link>
          <a href="#categories" className="btn btn-secondary px-7 py-3.5 text-base">Browse Categories</a>
        </div>
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
          <li className="flex items-center gap-2"><Zap size={16} /> Instant access after payment</li>
          <li className="flex items-center gap-2"><ShieldCheck size={16} /> Payments by Razorpay</li>
        </ul>
      </div>
      <HeroArt />
    </section>
  );
}

/* ------------------------------------------------------------ sections */
function Section({ id, title, text, action, children }: { id?: string; title: string; text?: string; action?: { to: string; label: string }; children: React.ReactNode }) {
  return (
    <section id={id} className="container-x scroll-mt-24 py-12">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl">{title}</h2>
          {text && <p className="mt-2 max-w-xl text-muted">{text}</p>}
        </div>
        {action && <Link to={action.to} className="btn btn-secondary btn-sm">{action.label}</Link>}
      </div>
      {children}
    </section>
  );
}

const BookGrid = ({ books }: { books: Book[] }) => (
  <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">{books.map((b) => <BookCard key={b.id} book={b} />)}</div>
);
const GridSkeleton = () => (
  <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[3/4.6]" />)}</div>
);

const why = [
  { icon: BookOpenCheck, title: "Practical, not padded", text: "Every eBook is focused on building things, so you spend your time coding instead of skimming theory.", bg: "bg-mint" },
  { icon: Zap, title: "Instant access", text: "Your eBook unlocks in My Library the moment your payment is confirmed.", bg: "bg-butter" },
  { icon: Lock, title: "Safe checkout", text: "Pay with UPI, cards or netbanking through Razorpay. We never see or store your card details.", bg: "bg-lavender" },
  { icon: Download, title: "Yours to keep", text: "Download your purchased PDFs whenever you need them, on any device.", bg: "bg-peach" },
];
const steps = [
  { icon: Search, title: "Find a book", text: "Search by title or browse a category." },
  { icon: BadgeCheck, title: "Pay securely", text: "Check out with Razorpay in a few taps." },
  { icon: Library, title: "Open My Library", text: "Your purchase appears there once payment is verified." },
  { icon: Download, title: "Download the PDF", text: "Get your eBook and start building." },
];

export default function Home() {
  const [featured, setFeatured] = useState<Book[] | null>(null);
  const [recent, setRecent] = useState<Book[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    Promise.all([
      api.get<BookList>("/api/books", { featured: true, page_size: 4 }),
      api.get<BookList>("/api/books", { sort: "newest", page_size: 4 }),
      api.get<Category[]>("/api/categories"),
    ]).then(([f, r, c]) => { setFeatured(f.items); setRecent(r.items); setCats(c); })
      .catch((e) => setError(e.message));
  };
  useEffect(load, []);

  const sortedCats = [...cats].sort((a, b) => b.book_count - a.book_count || a.name.localeCompare(b.name));

  return (
    <>
      <Hero />
      {error && <div className="container-x"><ErrorBox message={error} onRetry={load} /></div>}

      {(featured === null || featured.length > 0) && (
        <Section title="Featured eBooks" text="Hand-picked reads to start with." action={{ to: "/explore", label: "See all eBooks" }}>
          {featured === null ? <GridSkeleton /> : <BookGrid books={featured} />}
        </Section>
      )}

      <Section id="categories" title="Popular Categories" text="Pick a language or topic and go deeper.">
        {sortedCats.length === 0 ? (
          <p className="text-muted">Categories will show up here once they are added.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
            {sortedCats.map((c, i) => (
              <Link key={c.id} to={`/explore?category=${c.slug}`}
                className={`${pastelAt(i)} group flex min-h-28 flex-col justify-between rounded-3xl border border-ink/10 p-4 transition duration-200 hover:-translate-y-1 hover:shadow-lift`}>
                <span className="font-extrabold leading-tight">{c.name}</span>
                <span className="text-xs font-semibold text-ink/70">{c.book_count} {c.book_count === 1 ? "eBook" : "eBooks"}</span>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="Recently Added" text="The newest eBooks in the store." action={{ to: "/explore?sort=newest", label: "Browse newest" }}>
        {recent === null ? <GridSkeleton /> : recent.length === 0 ? (
          <Empty title="New eBooks are on the way" text="No eBooks have been published yet. Check back soon." />
        ) : <BookGrid books={recent} />}
      </Section>

      <Section title="Why Choose Startup Code?">
        <div className="grid gap-4 sm:grid-cols-2">
          {why.map(({ icon: Icon, title, text, bg }) => (
            <div key={title} className={`${bg} flex gap-4 rounded-3xl border border-ink/10 p-6`}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/80"><Icon size={22} /></span>
              <div><h3 className="text-lg">{title}</h3><p className="mt-1 text-sm text-ink/75">{text}</p></div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="How It Works">
        <ol className="grid gap-4 md:grid-cols-4">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="card relative p-6">
              <span className="absolute -top-3 left-6 grid h-7 w-7 place-items-center rounded-full bg-lavender-deep text-xs font-extrabold">{i + 1}</span>
              <Icon className="mb-3" size={24} />
              <h3 className="text-base">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
