"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "sonner";
import { UploadCloud, Film, Sparkles } from "lucide-react";

type Provider = "doodstream" | "streamtape" | "bigwarp" | "pixeldrain" | "krakenfiles";

type UploadStatus = {
  status: "idle" | "uploading" | "success" | "error";
  progress: number; // 0-100
  link?: string;
  error?: string;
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

    // start optimistic progress animation for each provider
    const timers: Partial<Record<Provider, any>> = {};
    selectedProviders.forEach((p) => {
      setStatuses((s) => ({ ...s, [p]: { status: "uploading", progress: 5 } }));
      timers[p] = setInterval(() => {
        setStatuses((s) => {
          const cur = s[p];
          if (!cur || cur.status !== "uploading") return s;
          const next = Math.min(90, cur.progress + 2 + Math.random() * 4);
          return { ...s, [p]: { ...cur, progress: next } };
        });
      }, 350);
    });

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mode", mode);
      fd.append("concurrency", String(concurrency));
      fd.append("providers", selectedProviders.join(","));
      // keys are loaded server-side now; do not send from client

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error("❌ Upload failed", { description: data?.error || res.statusText });
        setSummary({ kind: "error", title: "Upload failed", description: data?.error || res.statusText });
        return;
      }

      const results: { provider: Provider; success: boolean; link?: string; error?: string }[] = data.results || [];
      let successCount = 0;

      results.forEach((r) => {
        clearInterval(timers[r.provider]);
        if (r.success) {
          successCount++;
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
    } catch (e: any) {
      toast.error("❌ Upload error", { description: String(e) });
      setSummary({ kind: "error", title: "Upload error", description: String(e) });
    } finally {
      selectedProviders.forEach((p) => clearInterval(timers[p]));
      setUploading(false);
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => toast.success("Copied!"));
  }

  return (
    <div className="grid gap-6">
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
            {/* Dropzone */}
            <div
              className={`nb-dropzone nb-hover-pop p-8 bg-[var(--nb-yellow)]/50 cursor-pointer ${dragOver ? "ring-4 ring-black" : ""}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
            >
              <div className="flex items-center gap-4">
                <div className="nb-chip bg-[var(--nb-cyan)]">
                  <Film className="w-5 h-5" />
                  Video
                </div>
                <div className="nb-chip bg-[var(--nb-pink)]">
                  <UploadCloud className="w-5 h-5" />
                  Drop or Click to choose
                </div>
                <div className="nb-chip bg-[var(--nb-lime)]">
                  <Sparkles className="w-5 h-5" />
                  {file ? file.name : "No file selected"}
                </div>
              </div>
            </div>

            {/* Choose providers */}
            {availableProviders.length > 0 && (
              <div className="grid gap-1 pt-2">
                <Label className="nb-text">Choose providers</Label>
                <div className="flex flex-wrap gap-2">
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
                        className={`nb-chip nb-hover-pop ${active ? "ring-2 ring-black" : "opacity-70"}`}
                        style={{ background: providerColors[p] }}
                        aria-pressed={active}
                      >
                        <span className="nb-dot" style={{ background: "#000" }} />
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <div className="grid gap-2">
            <Label className="nb-text">Upload mode</Label>
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as any)} className="flex gap-4">
              <label className="flex items-center gap-2 nb-border nb-rounded px-3 py-2 bg-[var(--nb-cyan)]">
                <RadioGroupItem value="sequential" id="m1" />
                <span className="nb-text">Sequential</span>
              </label>
              <label className="flex items-center gap-2 nb-border nb-rounded px-3 py-2 bg-[var(--nb-pink)]">
                <RadioGroupItem value="parallel" id="m2" />
                <span className="nb-text">Parallel</span>
              </label>
              <label className="flex items-center gap-2 nb-border nb-rounded px-3 py-2 bg-[var(--nb-lime)]">
                <RadioGroupItem value="auto" id="m3" />
                <span className="nb-text">Auto</span>
              </label>
            </RadioGroup>
            {mode === "auto" && (
              <div className="flex items-center gap-3">
                <Label className="nb-text">Concurrency</Label>
                <select
                  className="nb-input nb-hover-pop bg-white"
                  value={concurrency}
                  onChange={(e) => setConcurrency(Number(e.target.value))}
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              disabled={uploading || selectedProviders.length === 0}
              className="nb-btn nb-hover-pop bg-[var(--nb-purple)] text-white disabled:opacity-60"
              onClick={onUpload}
            >
              {uploading ? "Uploading..." : "Start Upload"}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Per-host progress */}
      {selectedProviders.length > 0 && (
        <Card className="nb-card">
          <CardHeader>
            <CardTitle className="nb-text text-xl">Progress</CardTitle>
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
                  <Progress
                    value={st.progress}
                    className="h-4 nb-border nb-rounded"
                    style={{ backgroundColor: "#fff", borderColor: "#000" }}
                  />
                  <div className="h-2 -mt-4" style={{ background: providerColors[p], width: `${Math.max(8, st.progress)}%`, borderRadius: 9999 }} />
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

      {/* Results table */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text text-xl">Results</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hosting</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Link</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {selectedProviders.map((p) => {
                const st = statuses[p];
                return (
                  <TableRow key={p}>
                    <TableCell className="capitalize nb-text">{p}</TableCell>
                    <TableCell>
                      {st.status === "success" ? "✅ Success" : st.status === "error" ? "❌ Failed" : st.status === "uploading" ? "⚡ Uploading" : "—"}
                    </TableCell>
                    <TableCell>
                      {st.link ? (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button className="nb-btn bg-[var(--nb-cyan)]" onClick={() => copy(st.link!)}>
                                Copy link
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>Copied!</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : st.error ? (
                        <span className="text-red-600">{st.error}</span>
                      ) : (
                        <span>—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
