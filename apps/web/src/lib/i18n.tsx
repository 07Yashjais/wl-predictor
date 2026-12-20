"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { HI, HI_PATTERNS } from "./hi";

export type Lang = "en" | "hi";

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Translates an English UI string; unknown strings come back unchanged. */
  t: (s: string) => string;
}

const Ctx = createContext<I18n>({ lang: "en", setLang: () => {}, t: (s) => s });

function translate(s: string): string {
  const direct = HI[s];
  if (direct) return direct;
  for (const [re, fn] of HI_PATTERNS) {
    const m = s.match(re);
    if (m) return fn(m, translate);
  }
  return s;
}

/**
 * Starts as English on both server and first client render (so hydration matches), then switches to the
 * saved language. The choice is remembered on this device only.
 */
export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    try {
      if (localStorage.getItem("lang") === "hi") setLangState("hi");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("lang", l);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<I18n>(() => ({ lang, setLang, t: lang === "hi" ? translate : (s) => s }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;

/** Inline translated text for server components: <T>Privacy</T>. Children must be a plain string. */
export function T({ children }: { children: string }) {
  return <>{useT()(children)}</>;
}

/** Picks a pre-translated block of content (for long text with inline links, where string keys don't fit). */
export function Localized({ en, hi }: { en: React.ReactNode; hi: React.ReactNode }) {
  return <>{useI18n().lang === "hi" ? hi : en}</>;
}
