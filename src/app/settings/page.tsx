"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

const LS_KEY = "videoUploaderSettings" as const;

type Settings = {
  doodstreamApiKey?: string;
  streamtapeLogin?: string;
  streamtapeApiKey?: string;
  bigwarpApiKey?: string;
  pixeldrainApiKey?: string;
  krakenfilesApiKey?: string;
};

export default function SettingsPage() {
  const [values, setValues] = React.useState<Settings>({});

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data && typeof data === "object") {
            // If server has no keys but localStorage does, migrate once
            try {
              const raw = localStorage.getItem(LS_KEY);
              const ls = raw ? (JSON.parse(raw) as any) : null;
              const serverEmpty = !data || Object.keys(data).length === 0;
              const lsHas = ls && Object.keys(ls).length > 0;
              if (serverEmpty && lsHas) {
                await fetch("/api/settings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(ls),
                });
                setValues(ls);
                toast.success("Migrated settings from localStorage to server");
              } else {
                setValues(data);
              }
            } catch {
              setValues(data);
            }
          }
        }
      } catch {
        // fallback: localStorage if API unavailable
        try {
          const raw = localStorage.getItem(LS_KEY);
          if (raw && !cancelled) setValues(JSON.parse(raw));
        } catch {}
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function onChange<K extends keyof Settings>(key: K, val: Settings[K]) {
    setValues((s) => ({ ...s, [key]: val }));
  }

  async function onSave() {
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || res.statusText);
      }
      // optional: keep localStorage in sync for UI-only fallback
      try { localStorage.setItem(LS_KEY, JSON.stringify(values)); } catch {}
      toast.success("✅ Settings saved successfully", { duration: 3500 });
    } catch (e: any) {
      toast.error("❌ Failed to save settings", { description: String(e) });
    }
  }

  return (
    <div className="nb-container nb-container-wide">
      <Card className="w-full nb-section bg-[var(--nb-cyan)]/10 dark:bg-[var(--nb-cyan)]/15">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="nb-text text-2xl">⚙️ Settings</CardTitle>
            <span className="ml-auto nb-text text-xs font-extrabold tracking-widest uppercase opacity-80">API Keys</span>
          </div>
          <div className="text-sm opacity-80">Manage provider API keys</div>
        </CardHeader>
        <CardContent className="grid gap-5 px-3 md:px-5 md:grid-cols-2">
          <div className="w-full grid gap-2 nb-border nb-rounded nb-hover-pop p-2.5 md:p-3 bg-white dark:bg-white/10">
            <Label className="nb-text" htmlFor="dood">Doodstream API Key</Label>
            <Input
              id="dood"
              value={values.doodstreamApiKey ?? ""}
              onChange={(e) => onChange("doodstreamApiKey", e.target.value)}
              className="nb-input"
              placeholder="Enter Doodstream API key"
            />
          </div>
          <div className="w-full grid gap-2 nb-border nb-rounded nb-hover-pop p-2.5 md:p-3 bg-[var(--nb-yellow)]/30 dark:bg-[var(--nb-yellow)]/20">
            <Label className="nb-text" htmlFor="stlogin">Streamtape Login</Label>
            <Input
              id="stlogin"
              value={values.streamtapeLogin ?? ""}
              onChange={(e) => onChange("streamtapeLogin", e.target.value)}
              className="nb-input"
              placeholder="Enter Streamtape login"
            />
          </div>
          <div className="w-full grid gap-2 nb-border nb-rounded nb-hover-pop p-3 bg-[var(--nb-yellow)]/30 dark:bg-[var(--nb-yellow)]/20">
            <Label className="nb-text" htmlFor="stkey">Streamtape API Key</Label>
            <Input
              id="stkey"
              value={values.streamtapeApiKey ?? ""}
              onChange={(e) => onChange("streamtapeApiKey", e.target.value)}
              className="nb-input"
              placeholder="Enter Streamtape API key"
            />
          </div>
          <div className="w-full grid gap-2 nb-border nb-rounded nb-hover-pop p-2.5 md:p-3 bg-[var(--nb-pink)]/20 dark:bg-[var(--nb-pink)]/15">
            <Label className="nb-text" htmlFor="bw">Bigwarp API Key</Label>
            <Input
              id="bw"
              value={values.bigwarpApiKey ?? ""}
              onChange={(e) => onChange("bigwarpApiKey", e.target.value)}
              className="nb-input"
              placeholder="Enter Bigwarp API key"
            />
          </div>
          <div className="w-full grid gap-2 nb-border nb-rounded nb-hover-pop p-2.5 md:p-3 bg-[var(--nb-purple)]/20 dark:bg-[var(--nb-purple)]/15">
            <Label className="nb-text" htmlFor="px">Pixeldrain API Key</Label>
            <Input
              id="px"
              value={values.pixeldrainApiKey ?? ""}
              onChange={(e) => onChange("pixeldrainApiKey", e.target.value)}
              className="nb-input"
              placeholder="Enter Pixeldrain API key"
            />
          </div>
          <div className="w-full grid gap-2 nb-border nb-rounded nb-hover-pop p-2.5 md:p-3 bg-[var(--nb-lime)]/30 dark:bg-[var(--nb-lime)]/20">
            <Label className="nb-text" htmlFor="kr">Krakenfiles API Key</Label>
            <Input
              id="kr"
              value={values.krakenfilesApiKey ?? ""}
              onChange={(e) => onChange("krakenfilesApiKey", e.target.value)}
              className="nb-input"
              placeholder="Enter Krakenfiles API key"
            />
          </div>

          <div className="flex justify-end md:col-span-2">
            <button
              onClick={onSave}
              className="nb-btn nb-hover-pop bg-[var(--nb-red)] text-white"
            >
              Save Settings
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
