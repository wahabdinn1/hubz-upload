import { NextRequest } from "next/server";
import { createHash } from "crypto";
import { readKeys as readServerKeys } from "@/lib/server/settings";

export const runtime = "nodejs";

export type Provider =
  | "doodstream"
  | "streamtape"
  | "bigwarp"
  | "pixeldrain"
  | "krakenfiles";

type Result = {
  provider: Provider;
  success: boolean;
  link?: string;
  error?: string;
};

type Keys = {
  doodstreamApiKey?: string;
  streamtapeLogin?: string;
  streamtapeApiKey?: string;
  bigwarpApiKey?: string;
  pixeldrainApiKey?: string;
  krakenfilesApiKey?: string;
};

function btoaNode(input: string) {
  return Buffer.from(input, "utf8").toString("base64");
}

async function uploadKrakenfiles(buffer: Buffer, filename: string, apiKey: string): Promise<Result> {
  try {
    // Step 1: Get available server
    const srvRes = await fetch("https://krakenfiles.com/api/server/available", {
      headers: { Accept: "application/json" },
    });
    const srvJson: any = await srvRes.json().catch(() => ({}));
    if (!srvRes.ok || srvJson?.status !== 200 || !srvJson?.data?.url || !srvJson?.data?.serverAccessToken) {
      return {
        provider: "krakenfiles",
        success: false,
        error: srvJson?.data?.message || srvRes.statusText || "Failed to get upload server",
      };
    }
    const uploadUrl: string = srvJson.data.url;
    const serverAccessToken: string = srvJson.data.serverAccessToken;

    // Step 2: Upload file with X-AUTH-TOKEN header and form fields
    const form = new FormData();
    form.append("serverAccessToken", serverAccessToken);
    form.append("file", new Blob([new Uint8Array(buffer)], { type: "application/octet-stream" }), filename);

    const upRes = await fetch(uploadUrl, {
      method: "POST",
      headers: { "X-AUTH-TOKEN": apiKey },
      body: form,
    });
    const upJson: any = await upRes.json().catch(async () => {
      const t = await upRes.text();
      return { raw: t };
    });
    if (!upRes.ok || upJson?.status !== 200) {
      return {
        provider: "krakenfiles",
        success: false,
        error: upJson?.data?.message || upRes.statusText || "Upload failed",
      };
    }

    const link: string | undefined = upJson?.data?.url;
    return { provider: "krakenfiles", success: true, link };
  } catch (e: any) {
    return { provider: "krakenfiles", success: false, error: String(e) };
  }
}

async function uploadPixeldrain(buffer: Buffer, filename: string, apiKey: string): Promise<Result> {
  try {
    const res = await fetch("https://pixeldrain.com/api/file/", {
      method: "PUT",
      headers: {
        Authorization: `Basic ${btoaNode(":" + apiKey)}`,
        "Content-Type": "application/octet-stream",
        // Pixeldrain expects the original filename in this header
        "X-Filename": filename,
      },
      body: new Uint8Array(buffer),
    });
    const data = await res.json().catch(() => ({} as any));
    if (!res.ok) {
      return { provider: "pixeldrain", success: false, error: data?.message || res.statusText };
    }
    const id = data?.id as string | undefined;
    const link = id ? `https://pixeldrain.com/u/${id}` : undefined;
    return { provider: "pixeldrain", success: true, link };
  } catch (e: any) {
    return { provider: "pixeldrain", success: false, error: String(e) };
  }
}

async function uploadStreamtape(
  buffer: Buffer,
  filename: string,
  login: string,
  apiKey: string
): Promise<Result> {
  try {
    // 1) Compute sha256 required by Streamtape (improves caching/dup checks)
    const sha256 = createHash("sha256").update(buffer).digest("hex");

    // 2) Get an upload URL
    const ulRes = await fetch(
      `https://api.streamtape.com/file/ul?login=${encodeURIComponent(login)}&key=${encodeURIComponent(
        apiKey
      )}&sha256=${sha256}`,
      { method: "GET" }
    );
    const ulJson: any = await ulRes.json().catch(() => ({}));
    if (!ulRes.ok || ulJson?.status !== 200 || !ulJson?.result?.url) {
      return {
        provider: "streamtape",
        success: false,
        error: ulJson?.msg || ulRes.statusText || "Failed to obtain upload URL",
      };
    }
    const uploadUrl: string = ulJson.result.url;

    // 3) POST file as multipart/form-data. Field name per docs: file1
    const form = new FormData();
    form.append(
      "file1",
      new Blob([new Uint8Array(buffer)], { type: "application/octet-stream" }),
      filename
    );

    const upRes = await fetch(uploadUrl, { method: "POST", body: form });
    const upJson: any = await upRes.json().catch(async () => {
      // some servers may not return json; try text for debugging
      const t = await upRes.text();
      return { raw: t };
    });
    if (!upRes.ok) {
      return {
        provider: "streamtape",
        success: false,
        error: upJson?.msg || upRes.statusText || "Upload failed",
      };
    }

    // Try to derive a public link
    const linkId =
      upJson?.result?.linkid ||
      upJson?.result?.id ||
      upJson?.linkid ||
      upJson?.id ||
      null;
    const link = linkId
      ? `https://streamtape.com/v/${linkId}/${encodeURIComponent(filename)}`
      : undefined;

    return { provider: "streamtape", success: true, link };
  } catch (e: any) {
    return { provider: "streamtape", success: false, error: String(e) };
  }
}

async function uploadDoodstream(buffer: Buffer, filename: string, apiKey: string): Promise<Result> {
  try {
    // 1) Get upload server URL (updated domain doodapi.co)
    const srvRes = await fetch(`https://doodapi.co/api/upload/server?key=${encodeURIComponent(apiKey)}`);
    const srvJson: any = await srvRes.json().catch(() => ({}));
    if (!srvRes.ok || srvJson?.status !== 200 || !srvJson?.result) {
      return {
        provider: "doodstream",
        success: false,
        error: srvJson?.msg || srvRes.statusText || "Failed to obtain upload server",
      };
    }
    const uploadServerUrl: string = srvJson.result; // e.g., https://xxx.cloudatacdn.com/upload/01

    // 2) POST the file as multipart/form-data to the server, including API key
    const form = new FormData();
    // Doodstream expects the field name to be 'key'
    form.append("key", apiKey);
    form.append("file", new Blob([new Uint8Array(buffer)], { type: "application/octet-stream" }), filename);

    // Send directly to the upload server URL (no duplicate key in query)
    const upRes = await fetch(uploadServerUrl, { method: "POST", body: form });
    const upJson: any = await upRes.json().catch(async () => {
      const t = await upRes.text();
      return { raw: t };
    });
    if (!upRes.ok || upJson?.status !== 200) {
      return {
        provider: "doodstream",
        success: false,
        error: upJson?.msg || upRes.statusText || "Upload failed",
      };
    }

    // Response example has result as an array with file info
    const first = Array.isArray(upJson?.result) ? upJson.result[0] : upJson?.result;
    const link = first?.protected_embed || first?.embed_url || first?.download_url ||
      (first?.filecode ? `https://dood.la/e/${first.filecode}` : undefined);

    return { provider: "doodstream", success: true, link };
  } catch (e: any) {
    return { provider: "doodstream", success: false, error: String(e) };
  }
}

async function uploadStub(provider: Provider): Promise<Result> {
  return { provider, success: false, error: "Not implemented yet" };
}

async function uploadBigwarp(buffer: Buffer, filename: string, apiKey: string): Promise<Result> {
  try {
    // 1) Get upload server URL
    const srvRes = await fetch(`https://bigwarp.io/api/upload/server?key=${encodeURIComponent(apiKey)}`);
    const srvJson: any = await srvRes.json().catch(() => ({}));
    if (!srvRes.ok || srvJson?.status !== 200 || !srvJson?.result) {
      return {
        provider: "bigwarp",
        success: false,
        error: srvJson?.msg || srvRes.statusText || "Failed to obtain upload server",
      };
    }
    const uploadServerUrl: string = srvJson.result; // e.g., https://fs1.bigwarp.io/upload/01

    // 2) POST file as multipart/form-data with 'key' and 'file'
    const form = new FormData();
    form.append("key", apiKey);
    form.append("file", new Blob([new Uint8Array(buffer)], { type: "application/octet-stream" }), filename);

    const upRes = await fetch(uploadServerUrl, { method: "POST", body: form });
    const upJson: any = await upRes.json().catch(async () => {
      const t = await upRes.text();
      return { raw: t };
    });
    if (!upRes.ok || upJson?.status !== 200) {
      return {
        provider: "bigwarp",
        success: false,
        error: upJson?.msg || upRes.statusText || "Upload failed",
      };
    }

    // Extract first filecode and build a public link based on docs
    const first = Array.isArray(upJson?.files) ? upJson.files[0] : null;
    const filecode: string | undefined = first?.filecode;
    const link = filecode ? `https://bigwarp.io/${filecode}.html` : undefined;
    return { provider: "bigwarp", success: true, link };
  } catch (e: any) {
    return { provider: "bigwarp", success: false, error: String(e) };
  }
}

async function runWithLimit<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (true) {
      const idx = i++;
      if (idx >= tasks.length) break;
      const r = await tasks[idx]();
      results[idx] = r;
    }
  });
  await Promise.all(workers);
  return results;
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    if (!file) {
      return Response.json({ error: "Missing file" }, { status: 400 });
    }

    const mode = (form.get("mode") as string | null) ?? "auto"; // sequential | parallel | auto
    const concurrency = Number((form.get("concurrency") as string | null) ?? 2);
    const providersStr = (form.get("providers") as string | null) ?? "";

    // Load keys from server-side config file for security; ignore client-sent keys
    const keys: Keys = await readServerKeys();

    // Parse selected providers from client (optional) and filter by configured keys
    const allowed: Provider[] = ["doodstream", "streamtape", "bigwarp", "pixeldrain", "krakenfiles"];
    const requested = providersStr
      .split(",")
      .map((s) => s.trim() as Provider)
      .filter((p): p is Provider => allowed.includes(p));

    // Build list of providers that both requested (if any) and have keys configured
    const selectable: Provider[] = [];
    const pushIf = (p: Provider, cond: boolean) => { if (cond) selectable.push(p); };
    pushIf("doodstream", (!requested.length || requested.includes("doodstream")) && !!keys.doodstreamApiKey);
    pushIf(
      "streamtape",
      (!requested.length || requested.includes("streamtape")) && !!(keys.streamtapeLogin && keys.streamtapeApiKey)
    );
    pushIf("bigwarp", (!requested.length || requested.includes("bigwarp")) && !!keys.bigwarpApiKey);
    pushIf("pixeldrain", (!requested.length || requested.includes("pixeldrain")) && !!keys.pixeldrainApiKey);
    pushIf("krakenfiles", (!requested.length || requested.includes("krakenfiles")) && !!keys.krakenfilesApiKey);

    if (selectable.length === 0) {
      return Response.json({ error: "No API keys configured" }, { status: 400 });
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const filename = file.name || "upload.bin";

    const tasks = selectable.map((p) => {
      if (p === "doodstream") {
        return () => uploadDoodstream(buffer, filename, keys.doodstreamApiKey!);
      }
      if (p === "pixeldrain") {
        return () => uploadPixeldrain(buffer, filename, keys.pixeldrainApiKey!);
      }
      if (p === "streamtape") {
        return () => uploadStreamtape(buffer, filename, keys.streamtapeLogin!, keys.streamtapeApiKey!);
      }
      if (p === "bigwarp") {
        return () => uploadBigwarp(buffer, filename, keys.bigwarpApiKey!);
      }
      if (p === "krakenfiles") {
        return () => uploadKrakenfiles(buffer, filename, keys.krakenfilesApiKey!);
      }
      return () => uploadStub(p);
    });

    let results: Result[] = [];
    // Enforce sequential when user selected multiple providers
    if (mode === "sequential" || selectable.length > 1) {
      for (const t of tasks) {
        results.push(await t());
      }
    } else if (mode === "parallel") {
      results = await Promise.all(tasks.map((t) => t()));
    } else {
      // auto
      results = await runWithLimit(tasks, Math.max(1, Math.min(3, concurrency || 2)));
    }

    return Response.json({ results });
  } catch (e: any) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
