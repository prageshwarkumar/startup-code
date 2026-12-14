import { Code2 } from "lucide-react";
import { assetUrl } from "../lib/api";
import { hash, pastelAt } from "../lib/format";

interface Props { title: string; coverUrl?: string | null; label?: string; className?: string; size?: "sm" | "md" | "lg" }

/** Real cover when the admin uploaded one, otherwise a generated pastel cover. */
export default function BookCover({ title, coverUrl, label, className = "", size = "md" }: Props) {
  const src = assetUrl(coverUrl);
  if (src) {
    return <img src={src} alt={`Cover of ${title}`} loading="lazy" className={`aspect-[3/4] w-full rounded-2xl border border-ink/10 bg-white object-cover ${className}`} />;
  }
  const bg = pastelAt(hash(title));
  const text = size === "lg" ? "text-3xl" : size === "sm" ? "text-sm" : "text-xl";
  return (
    <div role="img" aria-label={`Cover of ${title}`} className={`relative flex aspect-[3/4] w-full overflow-hidden rounded-2xl border border-ink/10 ${bg} ${className}`}>
      <span className="w-[9%] shrink-0 bg-ink/10" aria-hidden />
      <div className="flex flex-1 flex-col justify-between p-[9%]">
        <Code2 size={size === "sm" ? 16 : 22} strokeWidth={2.5} aria-hidden />
        <div>
          <p className={`${text} font-extrabold leading-tight tracking-tight`}>{label ?? title}</p>
          <p className="mt-2 text-[0.65rem] font-semibold text-ink/60">Startup Code</p>
        </div>
      </div>
    </div>
  );
}
