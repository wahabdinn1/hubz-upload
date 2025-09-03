"use client";

import React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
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
  const { data: session, status } = useSession();
  const router = useRouter();
  const [values, setValues] = React.useState<Settings>({});

  // Redirect to login if not authenticated
  React.useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  // Show loading while checking authentication
  React.useEffect(() => {
    if (status === "loading") return;
    
    if (!session) {
      router.push("/login");
      return;
    }

    fetch("/api/settings")
      .then((res) => res.json())
      .then(setValues)
      .catch(console.error);
  }, [status, session, router]);

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin w-8 h-8 border-4 border-black border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!session) {
    return null;
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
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
      toast.success("Settings saved!");
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Save failed";
      toast.error(errorMsg);
    }
  }

  function onChange<K extends keyof Settings>(key: K, val: Settings[K]) {
    setValues((s) => ({ ...s, [key]: val }));
  }

  return (
    <div className="nb-container nb-container-wide">
      <Card className="w-full nb-section bg-[var(--nb-cyan)]/10 dark:bg-[var(--nb-cyan)]/15">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle className="nb-text text-2xl">⚙️ Settings</CardTitle>
            <div className="ml-auto flex items-center gap-2">
              <span className="nb-text text-xs font-extrabold tracking-widest uppercase opacity-80">API Keys</span>
              <Link href="/settings/api-keys-guide" className="nb-chip nb-hover-pop bg-[var(--nb-purple)] text-white">
                Panduan API Keys
              </Link>
            </div>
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
