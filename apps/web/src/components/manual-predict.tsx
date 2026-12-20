"use client";

import { useState } from "react";
import { LoaderCircleIcon } from "lucide-react";
import { CLASSES, QUOTAS, WL_TYPES, predictRequestSchema } from "@wl/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, predictManual, type PredictResponse } from "@/lib/api";
import { todayIST } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { NativeSelect } from "./native-select";
import { PredictionResult } from "./result-card";

const CLASS_NAMES: Record<(typeof CLASSES)[number], string> = {
  SL: "Sleeper (SL)", "3E": "3A Economy (3E)", "3A": "AC 3 Tier (3A)", "2A": "AC 2 Tier (2A)",
  "1A": "AC First (1A)", CC: "AC Chair Car (CC)", EC: "Executive Chair (EC)", "2S": "Second Sitting (2S)",
};
const QUOTA_NAMES: Record<(typeof QUOTAS)[number], string> = {
  GN: "General (GN)", TQ: "Tatkal (TQ)", PT: "Premium Tatkal (PT)", LD: "Ladies (LD)", SS: "Senior citizen (SS)",
};
const WL_NAMES: Record<(typeof WL_TYPES)[number], string> = {
  GNWL: "GNWL – General", RLWL: "RLWL – Remote location", PQWL: "PQWL – Pooled quota",
  TQWL: "TQWL – Tatkal", RAC: "RAC",
};

type Field = "trainNumber" | "travelDate" | "travelClass" | "quota" | "wlType" | "wlPosition" | "passengers";

const FIELD_ERRORS: Record<Field, string> = {
  trainNumber: "Enter the 5-digit train number.",
  travelDate: "Pick your travel date.",
  travelClass: "Pick a class.",
  quota: "Pick a quota.",
  wlType: "Pick the waitlist type.",
  wlPosition: "Enter a waitlist number from 1 to 500.",
  passengers: "1 to 6 passengers.",
};

export function ManualPredict() {
  const t = useT();
  const [form, setForm] = useState({
    trainNumber: "", travelDate: "", travelClass: "3A", quota: "GN", wlType: "GNWL", wlPosition: "", passengers: "1",
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictResponse | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Same Zod schema the API validates with, so the form and the server never disagree.
    const parsed = predictRequestSchema.safeParse({
      ...form,
      wlPosition: Number(form.wlPosition) || 0,
      passengers: Number(form.passengers),
    });
    if (!parsed.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as Field] = FIELD_ERRORS[issue.path[0] as Field];
      return setErrors(next);
    }
    setErrors({});
    setLoading(true);
    setApiError(null);
    setResult(null);
    try {
      setResult(await predictManual(parsed.data));
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const err = (k: Field) =>
    errors[k] && (
      <p id={`${k}-error`} className="text-xs text-destructive">
        {t(errors[k]!)}
      </p>
    );
  const a11y = (k: Field) => ({ "aria-invalid": !!errors[k] || undefined, "aria-describedby": errors[k] ? `${k}-error` : undefined });

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} noValidate className="grid grid-cols-2 gap-x-3 gap-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="trainNumber">{t("Train number")}</Label>
          <Input id="trainNumber" inputMode="numeric" maxLength={5} placeholder="12301" className="h-11 rounded-xl"
            value={form.trainNumber} onChange={(e) => setForm((f) => ({ ...f, trainNumber: e.target.value.replace(/\D/g, "") }))}
            {...a11y("trainNumber")} />
          {err("trainNumber")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="travelDate">{t("Travel date")}</Label>
          <Input id="travelDate" type="date" min={todayIST()} className="h-11 rounded-xl" value={form.travelDate} onChange={set("travelDate")} {...a11y("travelDate")} />
          {err("travelDate")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="travelClass">{t("Class")}</Label>
          <NativeSelect id="travelClass" value={form.travelClass} onChange={set("travelClass")}>
            {CLASSES.map((c) => <option key={c} value={c}>{CLASS_NAMES[c]}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quota">{t("Quota")}</Label>
          <NativeSelect id="quota" value={form.quota} onChange={set("quota")}>
            {QUOTAS.map((q) => <option key={q} value={q}>{QUOTA_NAMES[q]}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wlType">{t("Waitlist type")}</Label>
          <NativeSelect id="wlType" value={form.wlType} onChange={set("wlType")}>
            {WL_TYPES.map((t) => <option key={t} value={t}>{WL_NAMES[t]}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wlPosition">{t(form.wlType === "RAC" ? "RAC number" : "Waitlist number")}</Label>
          <Input id="wlPosition" inputMode="numeric" maxLength={3} placeholder="e.g. 24" className="h-11 rounded-xl"
            value={form.wlPosition} onChange={(e) => setForm((f) => ({ ...f, wlPosition: e.target.value.replace(/\D/g, "") }))}
            {...a11y("wlPosition")} />
          {err("wlPosition")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="passengers">{t("Passengers on the ticket")}</Label>
          <NativeSelect id="passengers" value={form.passengers} onChange={set("passengers")}>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </NativeSelect>
        </div>
        <div className="flex items-end">
          <Button type="submit" className="h-11 w-full rounded-xl" disabled={loading}>
            {loading ? <LoaderCircleIcon className="animate-spin" aria-label={t("Checking…")} /> : t("Check my chance →")}
          </Button>
        </div>
      </form>

      {apiError && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {apiError}
        </p>
      )}
      {result && (
        <Card className="rounded-2xl shadow-card animate-fade-up">
          <CardContent>
            <PredictionResult prediction={result} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
