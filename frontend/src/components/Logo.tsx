import { Link } from "react-router-dom";
import { Code2 } from "lucide-react";

export default function Logo({ className = "" }: { className?: string }) {
  return (
    <Link to="/" aria-label="Startup Code home" className={`inline-flex items-center gap-2.5 font-extrabold tracking-tight ${className}`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-lavender-deep shadow-soft"><Code2 size={20} strokeWidth={2.5} /></span>
      <span className="text-lg">Startup Code</span>
    </Link>
  );
}
