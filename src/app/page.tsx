"use client";

import React from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "sonner";
import { UploadCloud, Film, Sparkles, Loader2 } from "lucide-react";

type Provider = "doodstream" | "streamtape" | "bigwarp" | "pixeldrain" | "krakenfiles";

type UploadStatus = {
  status: "idle" | "uploading" | "success" | "error";
  progress: number; // 0-100
  link?: string;
  error?: string;
  verified?: boolean;
};

const providerColors: Record<Provider, string> = {
  doodstream: "var(--nb-pink)",
  streamtape: "var(--nb-cyan)",
  bigwarp: "var(--nb-lime)",
  pixeldrain: "var(--nb-purple)",
  krakenfiles: "var(--nb-yellow)",
};

const LS_KEY = "videoUploaderSettings" as const;

export default function Home() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [file, setFile] = React.useState<File | null>(null);
  const [mode, setMode] = React.useState<"sequential" | "parallel" | "auto">("auto");
  const [concurrency, setConcurrency] = React.useState<number>(2);
  const [settings, setSettings] = React.useState<Record<string, string>>({});
  const [uploading, setUploading] = React.useState(false);
  const [statuses, setStatuses] = React.useState<Record<Provider, UploadStatus>>({
    doodstream: { status: "idle", progress: 0 },
    streamtape: { status: "idle", progress: 0 },
    bigwarp: { status: "idle", progress: 0 },
    pixeldrain: { status: "idle", progress: 0 },
    krakenfiles: { status: "idle", progress: 0 },
  });
  const [selectedProviders, setSelectedProviders] = React.useState<Provider[]>([]);
  const [summary, setSummary] = React.useState<
    | { kind: "success" | "warning" | "error"; title: string; description?: string }
    | null
  >(null);
  const [dragOver, setDragOver] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const providerLabels: Record<Provider, string> = {
    doodstream: "Doodstream",
    streamtape: "Streamtape",
    bigwarp: "BigWarp",
    pixeldrain: "PixelDrain",
    krakenfiles: "Krakenfiles",
  };

  // Welcome alert visibility with timeout
  const [showWelcome, setShowWelcome] = React.useState(true);

  // Redirect to login if not authenticated
  React.useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  // Auto hide welcome alert after 5s when session is available
  React.useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => setShowWelcome(false), 5000);
    return () => clearTimeout(t);
  }, [session]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data && typeof data === "object") setSettings(data);
        } else {
          try {
            const raw = localStorage.getItem(LS_KEY);
            if (raw && !cancelled) setSettings(JSON.parse(raw));
          } catch {}
        }
      } catch {
        try {
          const raw = localStorage.getItem(LS_KEY);
          if (raw && !cancelled) setSettings(JSON.parse(raw));
        } catch {}
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const availableProviders = React.useMemo<Provider[]>(() => {
    const p: Provider[] = [];
    if (settings.doodstreamApiKey) p.push("doodstream");
    if (settings.streamtapeLogin && settings.streamtapeApiKey) p.push("streamtape");
    if (settings.bigwarpApiKey) p.push("bigwarp");
    if (settings.pixeldrainApiKey) p.push("pixeldrain");
    if (settings.krakenfilesApiKey) p.push("krakenfiles");
    return p;
  }, [settings]);

  // Default select all available providers when availability changes
  React.useEffect(() => {
    setSelectedProviders((prev) => {
      // if prev is empty or contains providers no longer available, reset to all available
      const stillValid = prev.filter((p) => availableProviders.includes(p));
      return stillValid.length === prev.length && prev.length > 0 ? prev : availableProviders;
    });
  }, [availableProviders]);

  // Show loading while checking authentication
  if (status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-lg">Loading...</span>
        </div>
      </div>
    );
  }

  // Show nothing if not authenticated (will redirect)
  if (!session) {
    return null;
  }

  function handleFiles(fs: FileList | null) {
    const f = fs?.[0];
    if (f) {
      setFile(f);
      toast.success("Video selected", { description: `${f.name}` });
    }
  }

  function resetStatuses() {
    setStatuses((s) => {
      const n: typeof s = { ...s };
      (Object.keys(n) as Provider[]).forEach((k) => (n[k] = { status: "idle", progress: 0 }));
      return n;
    });
  }

  // Direct upload to providers (bypasses server to avoid 2.9MB truncation)
  // Note: Only Doodstream is direct; others (Streamtape, BigWarp, Pixeldrain, Krakenfiles) use server route
  async function uploadDirectToProvider(file: File, provider: 'doodstream'): Promise<{ success: boolean; link?: string; error?: string }> {
    try {
      // Get upload URL from server
      const urlRes = await fetch(`/api/upload?provider=${provider}`);
      if (!urlRes.ok) {
        const data = await urlRes.json();
        return { success: false, error: data?.error || 'Failed to get upload URL' };
      }
      const { uploadUrl, fieldName, apiKey } = await urlRes.json();

      // Local helper: fallback to server route if direct upload fails (e.g., CORS)
      async function fallbackViaServer(): Promise<{ success: boolean; link?: string; error?: string }> {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('mode', 'sequential');
        fd.append('providers', provider);
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const data = await res.json();
        const r = data?.results?.[0];
        if (res.ok && r) {
          return { success: !!r.success, link: r.link, error: r.error };
        }
        return { success: false, error: data?.error || res.statusText || 'Server upload failed' };
      }

      // Upload directly to provider
      const form = new FormData();
      form.append(fieldName, file, file.name);
      
      // Add API key for Doodstream
      if (provider === 'doodstream' && apiKey) {
        form.append('api_key', apiKey);
      }
      
      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        body: form
      });
      
      const uploadText = await uploadRes.text();
      if (!uploadRes.ok) {
        // Direct upload failed (likely CORS/network). Fallback to server route.
        return await fallbackViaServer();
      }
      
      if (provider === 'doodstream') {
        // Parse Doodstream JSON response
        let response;
        try {
          response = JSON.parse(uploadText);
        } catch {
          // If JSON parsing fails, look for JSON in the text response
          const jsonMatch = uploadText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              response = JSON.parse(jsonMatch[0]);
            } catch {
              // Parsing failed; fallback to server
              return await fallbackViaServer();
            }
          } else {
            // No JSON in response; fallback to server
            return await fallbackViaServer();
          }
        }
        
        if (response.status === 200 && response.result && response.result.length > 0) {
          const first = response.result[0];
          const link = first.protected_embed || first.embed_url || 
            (first.filecode ? `https://dood.la/e/${first.filecode}` : undefined);
          if (link) {
            return { success: true, link };
          }
        }
        
        // Response indicates failure; fallback to server
        return await fallbackViaServer();
        
      }
      
      return { success: false, error: 'Unsupported provider' };
    } catch (e: unknown) {
      // Network/CORS error. Fallback to server route
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('mode', 'sequential');
        fd.append('providers', provider);
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const data = await res.json();
        const r = data?.results?.[0];
        if (res.ok && r) {
          return { success: !!r.success, link: r.link, error: r.error };
        }
        return { success: false, error: data?.error || res.statusText || String(e) };
      } catch (e2: unknown) {
        return { success: false, error: String(e2 || e) };
      }
    }
  }

  async function onUpload() {
    if (!file) {
      toast.warning("⚡ Please choose a video file first");
      return;
    }
    if (availableProviders.length === 0) {
      toast.warning("⚠️ Please configure your API keys in Settings before uploading.");
      return;
    }
    if (selectedProviders.length === 0) {
      toast.warning("⚠️ Please choose at least one provider");
      return;
    }
    setUploading(true);
    setSummary(null);
    resetStatuses();

    // Enhanced progress animations with visual feedback
    const timers: Partial<Record<Provider, NodeJS.Timeout>> = {};
    selectedProviders.forEach((p) => {
      setStatuses((s) => ({ ...s, [p]: { status: "uploading", progress: 8 } }));
      timers[p] = setInterval(() => {
        setStatuses((s) => {
          const cur = s[p];
          if (!cur || cur.status !== "uploading") return s;
          // More dynamic progress with varying speeds
          const speedVariation = Math.random() * 3 + 1; // 1-4x speed
          const increment = Math.random() * 2 + speedVariation;
          const next = Math.min(88, cur.progress + increment);
          return { ...s, [p]: { ...cur, progress: next } };
        });
      }, 250); // Faster updates for smoother animation
    });

    try {
      const results: { provider: Provider; success: boolean; link?: string; error?: string }[] = [];
      
      // Handle uploads based on mode
      const directProviders = ['doodstream'];
      const directSelected = selectedProviders.filter(p => directProviders.includes(p));
      const serverSelected = selectedProviders.filter(p => !directProviders.includes(p));

      if (mode === 'sequential' || (mode === 'auto' && selectedProviders.length <= 2)) {
        // Sequential: Upload one by one for better reliability
        for (const provider of directSelected) {
          setStatuses((s) => ({ ...s, [provider]: { status: "uploading", progress: 15 } }));
          
          const result = await uploadDirectToProvider(file, provider as 'doodstream');
          results.push({ provider: provider as Provider, ...result });
          
          clearInterval(timers[provider]);
          if (result.success) {
            setStatuses((s) => ({ ...s, [provider]: { status: "success", progress: 100, link: result.link } }));
          } else {
            setStatuses((s) => ({ ...s, [provider]: { status: "error", progress: 100, error: result.error } }));
          }
          
          // Brief pause between sequential uploads for better UX
          if (directSelected.indexOf(provider) < directSelected.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }
        
        // Handle server providers sequentially too
        for (const provider of serverSelected) {
          setStatuses((s) => ({ ...s, [provider]: { status: "uploading", progress: 15 } }));
          
          const fd = new FormData();
          fd.append("file", file);
          fd.append("mode", "sequential");
          fd.append("concurrency", "1");
          fd.append("providers", provider);
          
          const res = await fetch("/api/upload", { method: "POST", body: fd });
          const data = await res.json();
          
          clearInterval(timers[provider]);
          if (res.ok && data.results?.[0]?.success) {
            const result = data.results[0];
            results.push(result);
            setStatuses((s) => ({ ...s, [provider]: { status: "success", progress: 100, link: result.link } }));
          } else {
            const error = data.results?.[0]?.error || data.error || "Upload failed";
            results.push({ provider, success: false, error });
            setStatuses((s) => ({ ...s, [provider]: { status: "error", progress: 100, error } }));
          }
          
          // Brief pause between sequential uploads
          if (serverSelected.indexOf(provider) < serverSelected.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }
      } else {
        // Parallel: Upload all at once
        const directPromises = directSelected.map(async (provider) => {
          const result = await uploadDirectToProvider(file, provider as 'doodstream');
          
          clearInterval(timers[provider]);
          if (result.success) {
            setStatuses((s) => ({ ...s, [provider]: { status: "success", progress: 100, link: result.link } }));
          } else {
            setStatuses((s) => ({ ...s, [provider]: { status: "error", progress: 100, error: result.error } }));
          }
          
          return { provider: provider as Provider, ...result };
        });
        
        const directResults = await Promise.all(directPromises);
        results.push(...directResults);
        
        // Handle server providers in parallel too  
        if (serverSelected.length > 0) {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("mode", mode);
          fd.append("concurrency", String(concurrency));
          fd.append("providers", serverSelected.join(","));

          const res = await fetch("/api/upload", { method: "POST", body: fd });
          const data = await res.json();
          if (!res.ok) {
            toast.error("❌ Upload failed", { description: data?.error || res.statusText });
            setSummary({ kind: "error", title: "Upload failed", description: data?.error || res.statusText });
            return;
          }

          const serverResults: { provider: Provider; success: boolean; link?: string; error?: string }[] = data.results || [];
          results.push(...serverResults);
          
          serverResults.forEach((r) => {
            clearInterval(timers[r.provider]);
            if (r.success) {
              setStatuses((s) => ({
                ...s,
                [r.provider]: { status: "success", progress: 100, link: r.link },
              }));
            } else {
              setStatuses((s) => ({
                ...s,
                [r.provider]: { status: "error", progress: 100, error: r.error || "Failed" },
              }));
            }
          });
        }
      }

      const successCount = results.filter(r => r.success).length;
      
      if (successCount === results.length) {
        toast.success("🎉 All uploads succeeded");
        setSummary({ kind: "success", title: "All uploads succeeded", description: `${successCount} of ${results.length} completed.` });
      } else if (successCount > 0) {
        toast.warning("⚡ Some uploads failed", { description: `${results.length - successCount} failed` });
        setSummary({ kind: "warning", title: "Some uploads failed", description: `${results.length - successCount} failed` });
      } else {
        toast.error("❌ All uploads failed");
        setSummary({ kind: "error", title: "All uploads failed", description: "Please check API keys or try again." });
      }
    } catch (e: unknown) {
      const errorMsg = e instanceof Error ? e.message : String(e);
      toast.error("❌ Upload error", { description: errorMsg });
      setSummary({ kind: "error", title: "Upload error", description: errorMsg });
    } finally {
      selectedProviders.forEach((p) => timers[p] && clearInterval(timers[p]));
      setUploading(false);
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => toast.success("Copied!"));
  }

  return (
    <div className="grid gap-6">
      {/* Welcome alert with timeout */}
      {showWelcome && (
        <Alert className="nb-card bg-[var(--nb-cyan)]">
          <AlertTitle className="nb-text">Welcome, {session?.user?.name || 'User'}!</AlertTitle>
          <AlertDescription className="nb-text">Ready to upload videos 🎥</AlertDescription>
        </Alert>
      )}
      {/* Alerts for missing API keys */}
      {availableProviders.length === 0 && (
        <Alert className="nb-card bg-[var(--nb-yellow)]">
          <AlertTitle className="nb-text">Missing API keys</AlertTitle>
          <AlertDescription className="nb-text">Please configure your API keys in Settings before uploading.</AlertDescription>
        </Alert>
      )}

      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text text-2xl">🎥 Upload</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          <div className="grid gap-2">
            <Label className="nb-text" htmlFor="file">Select video file</Label>
            {/* Hidden input for accessibility + programmatic open */}
            <Input
              id="file"
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            {/* Enhanced Dropzone with better neobrutalism */}
            <div
              className={`nb-dropzone nb-hover-pop p-8 cursor-pointer transition-all duration-300 ${
                dragOver 
                  ? "bg-[var(--nb-lime)] ring-4 ring-ring transform scale-[1.02]" 
                  : "bg-[var(--nb-yellow)]/70 hover:bg-[var(--nb-yellow)]"
              }`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
            >
              <div className="flex flex-col items-center gap-4">
                <div className="flex items-center gap-3 flex-wrap justify-center">
                  <div className="nb-chip bg-[var(--nb-cyan)] nb-hover-pop">
                    <Film className="w-5 h-5" />
                    <span className="font-bold">Video</span>
                  </div>
                  <div className="nb-chip bg-[var(--nb-pink)] nb-hover-pop">
                    <UploadCloud className="w-5 h-5" />
                    <span className="font-bold">Drop or Click</span>
                  </div>
                </div>
                {file && (
                  <div className="nb-chip bg-[var(--nb-lime)] nb-hover-pop max-w-full">
                    <Sparkles className="w-5 h-5 text-foreground" />
                    <span className="font-bold truncate">{file.name}</span>
                  </div>
                )}
                {!file && (
                  <div className="text-center">
                    <p className="nb-text text-lg font-bold">Ready for upload! 🚀</p>
                    <p className="text-sm text-muted-foreground">Support all video formats</p>
                  </div>
                )}
              </div>
            </div>

            {/* Choose providers (redesigned) */}
            {availableProviders.length > 0 && (
              <div className="grid gap-3 pt-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <Label className="nb-text text-base font-bold">Choose Providers</Label>
                  <span className="nb-chip bg-card">{selectedProviders.length}/{availableProviders.length} selected</span>
                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      className="nb-chip nb-hover-pop bg-[var(--nb-lime)]"
                      onClick={() => setSelectedProviders(availableProviders)}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="nb-chip nb-hover-pop bg-[var(--nb-yellow)]"
                      onClick={() => setSelectedProviders([])}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="nb-chip nb-hover-pop bg-[var(--nb-cyan)]"
                      onClick={() =>
                        setSelectedProviders((cur) =>
                          availableProviders.filter((p) => !cur.includes(p))
                        )
                      }
                    >
                      Invert
                    </button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {availableProviders.map((p) => {
                    const active = selectedProviders.includes(p);
                    return (
                      <button
                        type="button"
                        key={p}
                        onClick={() =>
                          setSelectedProviders((cur) =>
                            cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]
                          )
                        }
                        className={`text-left nb-border nb-rounded p-3 nb-hover-pop transition-all duration-200 ${
                          active
                            ? "ring-4 ring-ring transform scale-[1.02]"
                            : "opacity-80 hover:opacity-100"
                        }`}
                        style={{ background: `color-mix(in oklch, ${providerColors[p]} 18%, transparent)` }}
                        aria-pressed={active}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="nb-dot" style={{ background: providerColors[p] }} />
                            <span className="nb-text font-bold capitalize">{providerLabels[p]}</span>
                          </div>
                          <span className="nb-chip bg-card">{active ? "Selected" : "Tap to select"}</span>
                        </div>
                        <div className="mt-2 text-xs text-muted-foreground">
                          {p === 'doodstream' && 'Fast with direct upload + server fallback'}
                          {p === 'bigwarp' && 'Resilient with retries and browser-like headers'}
                          {p === 'pixeldrain' && 'Reliable PUT with Basic auth and long timeout'}
                          {p === 'streamtape' && 'Verified after upload for extra safety'}
                          {p === 'krakenfiles' && 'Experimental (stubbed)'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <div className="grid gap-3">
            <div className="flex items-center gap-2">
              <Label className="nb-text text-lg font-bold">⚡ Upload Strategy</Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="nb-chip bg-card cursor-help">?</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    <div className="max-w-xs text-sm">
                      Sequential: aman & stabil. Parallel: cepat tapi bisa error pada host flakey. Auto: pintar memilih berdasarkan jumlah host.
                    </div>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as "sequential" | "parallel" | "auto")}>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={`nb-border nb-rounded p-3 cursor-pointer transition-all duration-200 nb-hover-pop ${
                  mode === 'sequential' ? 'bg-[var(--nb-cyan)] ring-4 ring-ring transform scale-[1.02]' : 'bg-[var(--nb-cyan)]/50 hover:bg-[var(--nb-cyan)]'
                }`}>
                  <div className="flex items-center gap-3">
                    <RadioGroupItem value="sequential" id="m1" />
                    <div className="flex flex-col">
                      <span className="nb-text font-bold">Sequential</span>
                      <span className="text-xs text-muted-foreground">One by one, most reliable</span>
                    </div>
                  </div>
                </label>
                <label className={`nb-border nb-rounded p-3 cursor-pointer transition-all duration-200 nb-hover-pop ${
                  mode === 'parallel' ? 'bg-[var(--nb-pink)] ring-4 ring-ring transform scale-[1.02]' : 'bg-[var(--nb-pink)]/50 hover:bg-[var(--nb-pink)]'
                }`}>
                  <div className="flex items-center gap-3">
                    <RadioGroupItem value="parallel" id="m2" />
                    <div className="flex flex-col">
                      <span className="nb-text font-bold">Parallel</span>
                      <span className="text-xs text-muted-foreground">Fastest, higher risk</span>
                    </div>
                  </div>
                </label>
                <label className={`nb-border nb-rounded p-3 cursor-pointer transition-all duration-200 nb-hover-pop ${
                  mode === 'auto' ? 'bg-[var(--nb-lime)] ring-4 ring-ring transform scale-[1.02]' : 'bg-[var(--nb-lime)]/50 hover:bg-[var(--nb-lime)]'
                }`}>
                  <div className="flex items-center gap-3">
                    <RadioGroupItem value="auto" id="m3" />
                    <div className="flex flex-col">
                      <span className="nb-text font-bold">Auto</span>
                      <span className="text-xs text-muted-foreground">Smart balance</span>
                    </div>
                  </div>
                </label>
              </div>
            </RadioGroup>
            {mode === "auto" && (
              <div className="grid gap-2 nb-border nb-rounded p-3 bg-card">
                <div className="flex items-center justify-between">
                  <Label className="nb-text">Concurrency</Label>
                  <span className="nb-chip bg-[var(--nb-purple)] text-foreground">{concurrency} tasks</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={1}
                  value={concurrency}
                  onChange={(e) => setConcurrency(Number(e.target.value))}
                  className="w-full accent-accent"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>1</span>
                  <span>2</span>
                  <span>3</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-center">
            <button
              disabled={uploading || selectedProviders.length === 0}
              className={`nb-btn nb-hover-pop text-foreground font-bold text-lg px-8 py-4 transition-all duration-300 ${
                uploading || selectedProviders.length === 0 
                  ? "bg-gray-400 cursor-not-allowed opacity-60" 
                  : "bg-[var(--nb-purple)] hover:bg-[var(--nb-purple)]/80 transform hover:scale-105 hover:shadow-2xl"
              }`}
              onClick={onUpload}
            >
              {uploading ? (
                <div className="flex items-center gap-3">
                  <div className="animate-spin w-5 h-5 border-2 border-foreground border-t-transparent rounded-full" />
                  <span>Uploading Magic... ✨</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span>🚀 Launch Upload</span>
                </div>
              )}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Enhanced Per-host progress with better neobrutalism */}
      {selectedProviders.length > 0 && (
        <Card className="nb-card">
          <CardHeader>
            <CardTitle className="nb-text text-xl">📊 Live Progress Tracker</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {selectedProviders.map((p) => {
              const st = statuses[p];
              return (
                <div key={p} className="grid gap-2">
                  <div className="flex justify-between items-center">
                    <span className="nb-text capitalize">{p}</span>
                    <span className="text-sm">
                      {st.status === "uploading" && "Uploading..."}
                      {st.status === "success" && "✅ Success"}
                      {st.status === "error" && "❌ Failed"}
                      {st.status === "idle" && "Idle"}
                    </span>
                  </div>
                  <div className="relative">
                    <Progress
                      value={st.progress}
                      className="h-4 nb-border nb-rounded bg-secondary/50"
                    />
                    {/* Animated progress overlay with pulsing effect */}
                    <div 
                      className={`h-2 -mt-4 transition-all duration-300 ${st.status === "uploading" ? "animate-pulse" : ""}`}
                      style={{ 
                        background: st.status === "uploading" 
                          ? `linear-gradient(90deg, ${providerColors[p]} 0%, color-mix(in oklch, ${providerColors[p]} 60%, transparent) 50%, ${providerColors[p]} 100%)`
                          : providerColors[p], 
                        width: `${Math.max(8, st.progress)}%`, 
                        borderRadius: 9999,
                      }}
                    />
                    {/* Progress percentage text */}
                    {st.status === "uploading" && (
                      <div className="absolute right-2 top-0 text-xs font-bold text-foreground">
                        {Math.round(st.progress)}%
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Summary Alert */}
      {summary && (
        <Alert
          className={`nb-card ${
            summary.kind === "success"
              ? "bg-[var(--nb-lime)]"
              : summary.kind === "warning"
              ? "bg-[var(--nb-yellow)]"
              : "bg-[var(--nb-red)]"
          }`}
        >
          <AlertTitle className="nb-text">{summary.title}</AlertTitle>
          {summary.description && (
            <AlertDescription className="nb-text">{summary.description}</AlertDescription>
          )}
        </Alert>
      )}

      {/* Results (redesigned as cards) */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text text-xl">Results</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {selectedProviders.map((p) => {
            const st = statuses[p];
            const bg = `color-mix(in oklch, ${providerColors[p]} 18%, transparent)`;
            return (
              <div key={p} className="nb-border nb-rounded p-3 nb-hover-pop" style={{ background: bg }}>
                <div className="flex items-center justify-between">
                  <span className="nb-text font-bold capitalize">{p}</span>
                  <span className="nb-chip bg-card">
                    {st.status === "success"
                      ? "✅ Success"
                      : st.status === "error"
                      ? "❌ Failed"
                      : st.status === "uploading"
                      ? "⚡ Uploading"
                      : "—"}
                  </span>
                </div>
                <div className="mt-2 text-sm">
                  {st.link ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        className="nb-btn bg-[var(--nb-cyan)]"
                        href={st.link}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open link
                      </a>
                      <button className="nb-btn bg-[var(--nb-purple)] text-foreground" onClick={() => copy(st.link!)}>
                        Copy link
                      </button>
                    </div>
                  ) : st.error ? (
                    <span className="text-destructive break-words">{st.error}</span>
                  ) : (
                    <span className="text-muted-foreground">Waiting for result…</span>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
