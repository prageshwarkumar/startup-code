import { NavLink, Outlet } from "react-router-dom";
import { BarChart3, BookOpen, Home, Inbox, LayoutGrid, Receipt, Users } from "lucide-react";
import Logo from "../../components/Logo";

const items = [
  { to: "/admin", label: "Overview", icon: BarChart3, end: true },
  { to: "/admin/books", label: "eBooks", icon: BookOpen },
  { to: "/admin/categories", label: "Categories", icon: LayoutGrid },
  { to: "/admin/orders", label: "Orders", icon: Receipt },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/messages", label: "Messages", icon: Inbox },
];

export default function AdminLayout() {
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-ink/10 bg-white/70 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-4 md:block"><Logo /><p className="mt-1 hidden text-xs font-semibold text-muted md:block">Admin dashboard</p></div>
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex shrink-0 items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-semibold transition hover:bg-lavender ${isActive ? "bg-lavender-deep" : ""}`}>
              <Icon size={17} /> {label}
            </NavLink>
          ))}
          <NavLink to="/" className="flex shrink-0 items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-semibold text-muted transition hover:bg-lavender md:mt-4"><Home size={17} /> View store</NavLink>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-5 sm:p-8"><Outlet /></main>
    </div>
  );
}
