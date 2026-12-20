"use client";

import { LanguagesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export function LanguageToggle() {
  const { lang, setLang } = useI18n();
  const next = lang === "hi" ? "en" : "hi";
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-9 gap-1.5 px-2.5"
      onClick={() => setLang(next)}
      aria-label={lang === "hi" ? "Switch to English" : "हिन्दी में देखें"}
      lang={lang === "hi" ? "en" : "hi"}
    >
      <LanguagesIcon aria-hidden />
      <span className="text-sm font-medium">{lang === "hi" ? "EN" : "हिन्दी"}</span>
    </Button>
  );
}
