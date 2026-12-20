import Link from "next/link";
import { AuthControls } from "./auth-bar";
import { T } from "@/lib/i18n";
import { LanguageToggle } from "./language-toggle";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/privacy", label: "Privacy" },
];

/** Sticky top bar on every page. Frosted so content scrolls softly beneath it. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-6">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
                <T>{n.label}</T>
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-1.5">
          <LanguageToggle />
          <ThemeToggle />
          <AuthControls />
        </div>
      </div>
    </header>
  );
}
