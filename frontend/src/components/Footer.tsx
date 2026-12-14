import { Link } from "react-router-dom";
import { Github, Instagram, Linkedin, Mail, Twitter, Youtube } from "lucide-react";
import { socials, supportEmail } from "../lib/config";
import Logo from "./Logo";

const icons = [
  ["github", Github, "GitHub"], ["instagram", Instagram, "Instagram"], ["twitter", Twitter, "X (Twitter)"],
  ["linkedin", Linkedin, "LinkedIn"], ["youtube", Youtube, "YouTube"],
] as const;

export default function Footer() {
  const social = icons.filter(([k]) => socials[k]);
  return (
    <footer className="mt-24 border-t border-ink/10 bg-white/60">
      <div className="container-x grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm text-muted">Practical programming eBooks for developers who want to build more.</p>
          <div className="flex gap-2">
            {social.map(([k, Icon, name]) => (
              <a key={k} href={socials[k]} target="_blank" rel="noreferrer noopener" aria-label={name} className="grid h-10 w-10 place-items-center rounded-full bg-lavender transition hover:bg-lavender-deep"><Icon size={18} /></a>
            ))}
            {supportEmail && <a href={`mailto:${supportEmail}`} aria-label="Email us" className="grid h-10 w-10 place-items-center rounded-full bg-mint transition hover:bg-mint-deep"><Mail size={18} /></a>}
          </div>
        </div>
        <FooterCol title="Shop" items={[["Explore eBooks", "/explore"], ["My Library", "/library"], ["Dashboard", "/dashboard"]]} />
        <FooterCol title="Company" items={[["About us", "/about"], ["Contact us", "/contact"]]} />
        <FooterCol title="Legal" items={[["Privacy Policy", "/privacy"], ["Terms and Conditions", "/terms"], ["Refund Policy", "/refund"]]} />
      </div>
      <div className="border-t border-ink/10 py-5 text-center text-xs text-muted">© {new Date().getFullYear()} Startup Code. All rights reserved.</div>
    </footer>
  );
}

function FooterCol({ title, items }: { title: string; items: [string, string][] }) {
  return (
    <nav aria-label={title}>
      <h2 className="mb-3 text-sm">{title}</h2>
      <ul className="space-y-2 text-sm text-muted">
        {items.map(([label, to]) => <li key={to}><Link to={to} className="transition hover:text-ink hover:underline">{label}</Link></li>)}
      </ul>
    </nav>
  );
}
