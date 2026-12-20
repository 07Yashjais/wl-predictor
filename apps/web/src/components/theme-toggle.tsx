"use client";

import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

/** Light/dark switch. The choice is remembered; until someone picks, the device setting is followed. */
export function ThemeToggle() {
  const t = useT();
  const [dark, setDark] = useState<boolean | null>(null);

  // The inline script in layout.tsx already set the class before first paint; read it back.
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  }

  return (
    <Button variant="ghost" size="icon" className="size-9" onClick={toggle} aria-label={t(dark ? "Switch to light mode" : "Switch to dark mode")}>
      {dark === null ? <SunIcon className="opacity-0" /> : dark ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}
