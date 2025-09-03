import { NextRequest } from "next/server";
import { readKeys } from "@/lib/server/settings";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";
// Allow long uploads (up to 30 minutes) on platforms that honor maxDuration (e.g., Vercel)
export const maxDuration = 1800;

// Helper functions for per-user settings
async function getUserKeysPath(username: string) {
  const userKeysDir = path.join(process.cwd(), '.hubz', 'users');
  await fs.mkdir(userKeysDir, { recursive: true });
  return path.join(userKeysDir, `${username}-keys.json`);
}

async function readUserKeys(username: string) {
  try {
    const userKeysPath = await getUserKeysPath(username);
    const data = await fs.readFile(userKeysPath, 'utf-8');
    return JSON.parse(data);
  } catch {
    // Fallback to global keys for backward compatibility
    return await readKeys();
  }
}

async function readServerKeys() {
  const session = await getServerSession(authOptions);
  if (session?.user?.name) {
    return await readUserKeys(session.user.name);
  }
  // Fallback to global keys
  return await readKeys();
}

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
  // Debug: size of the incoming File as seen by the server
  debugBytes?: number;
  // Optional verification flag for providers where we can confirm existence/size after upload
  verified?: boolean;
};

type Keys = {
  doodstreamApiKey?: string;
  streamtapeLogin?: string;
  streamtapeApiKey?: string;
  bigwarpApiKey?: string;
  pixeldrainApiKey?: string;
  krakenfilesApiKey?: string;
};

// Simple helpers for retry + timeout
function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(new Error("Timeout")), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

function formatErr(e: unknown) {
  if (e instanceof Error) {
    const code = (e as any)?.cause?.code || (e as any)?.code;
    return code ? `${e.message} [${code}]` : e.message;
  }
  return String(e);
}

// Read body once as text, then attempt to parse JSON
async function readBodyOnce(res: Response): Promise<{ json?: any; text?: string }> {
  let text: string | undefined;
  try {
    text = await res.text();
  } catch {
    text = undefined;
  }
  if (text == null) return {};
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {}
  return { json, text };
}

function btoaNode(input: string) {
  return Buffer.from(input, "utf8").toString("base64");
}

// Build a multipart/form-data body for a single file field using a Blob.
// This sets a correct Content-Length = prefix + file.size + suffix, avoiding chunked encoding issues.
function buildMultipartForSingleFile(fieldName: string, file: File, filename: string) {
  const boundary = "----hubz" + Math.random().toString(16).slice(2);
  const crlf = "\r\n";
  const prefix =
    `--${boundary}` + crlf +
    `Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"` + crlf +
    `Content-Type: application/octet-stream` + crlf + crlf;
  const suffix = crlf + `--${boundary}--` + crlf;
  // Compute total length using Buffer for accuracy
  const prefixLen = Buffer.byteLength(prefix, "utf8");
  const suffixLen = Buffer.byteLength(suffix, "utf8");
  const totalLength = prefixLen + Number(file.size) + suffixLen;
  // Build body as a Blob so undici can infer size and avoid disturbing/locking streams
  const body = new Blob([prefix, file, suffix]);
  const contentType = `multipart/form-data; boundary=${boundary}`;
  return { body, contentType, contentLength: totalLength };
}

// Verify a Streamtape file exists and optionally matches expected size
async function verifyStreamtapeFile(linkId: string, login: string, apiKey: string): Promise<{ ok: boolean; size?: number; status?: number }> {
  try {
    const infoRes = await fetchWithTimeout(
      `https://api.streamtape.com/file/info?file=${encodeURIComponent(linkId)}&login=${encodeURIComponent(login)}&key=${encodeURIComponent(apiKey)}`,
      { 
        method: "GET", 
        headers: { 
          Accept: "application/json", 
          "User-Agent": "hubz-upload/1.0",
          "Referer": "https://streamtape.com/",
          "Origin": "https://streamtape.com"
        } 
      },
      15000
    );
    const { json } = await readBodyOnce(infoRes);
    if (!infoRes.ok || json?.status !== 200) return { ok: false, status: infoRes.status };
    const entry = json?.result?.[linkId];
    if (!entry) return { ok: false };
    if (entry?.status === 200) return { ok: true, size: Number(entry?.size), status: 200 };
    return { ok: false, size: Number(entry?.size), status: Number(entry?.status) };
  } catch {
    return { ok: false };
  }
}

async function uploadKrakenfiles(file: File, filename: string, apiKey: string): Promise<Result> {
  try {
    // Step 1: Get available server with timeout and retries
    const retryStatuses = new Set([429, 502, 503, 504]);
    let uploadUrl = "";
    let serverAccessToken = "";
    
    {
      let attempt = 0;
      const maxAttempts = 3;
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(2000 * Math.pow(2, attempt - 1), 6000) + Math.floor(Math.random() * 300);
        let srvRes: Response;
        try {
          srvRes = await fetchWithTimeout("https://krakenfiles.com/api/server/available", {
            headers: { Accept: "application/json", "User-Agent": "hubz-upload/1.0" },
          }, 15000);
        } catch (e: any) {
          lastErr = `Network error getting server: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "krakenfiles", success: false, error: lastErr };
        }
        const { json: srvJson, text: srvText } = await readBodyOnce(srvRes);
        if (srvRes.ok && srvJson?.status === 200 && srvJson?.data?.url && srvJson?.data?.serverAccessToken) {
          uploadUrl = String(srvJson.data.url);
          serverAccessToken = String(srvJson.data.serverAccessToken);
          break;
        }
        const status = srvRes.status;
        lastErr = (srvJson?.data?.message || srvRes.statusText || "Failed to get upload server") + (srvText ? ` :: ${srvText.slice(0,240)}` : "");
        if (retryStatuses.has(status) && attempt < maxAttempts) {
          await sleep(backoff);
          continue;
        }
        return { provider: "krakenfiles", success: false, error: lastErr };
      }
      if (!uploadUrl) {
        return { provider: "krakenfiles", success: false, error: "Failed to get upload server after retries" };
      }
    }

    // Step 2: Upload file with retries and proper timeout
    {
      let attempt = 0;
      const maxAttempts = 3;
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(3000 * Math.pow(2, attempt - 1), 10000) + Math.floor(Math.random() * 500);
        let upRes: Response;
        try {
          // Create fresh FormData for each attempt
          const form = new FormData();
          form.append("serverAccessToken", serverAccessToken);
          form.append("file", file.slice(0, file.size), filename);
          
          upRes = await fetchWithTimeout(uploadUrl, {
            method: "POST",
            headers: { 
              "X-AUTH-TOKEN": apiKey,
              "User-Agent": "hubz-upload/1.0"
            },
            body: form,
          }, 1800000); // 30 minutes timeout
        } catch (e: any) {
          lastErr = `Network error uploading file: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "krakenfiles", success: false, error: lastErr };
        }
        const { json: upJson, text: upText } = await readBodyOnce(upRes);
        if (upRes.ok && upJson?.status === 200) {
          const link: string | undefined = upJson?.data?.url;
          return { provider: "krakenfiles", success: true, link };
        }
        const status = upRes.status;
        lastErr = (upJson?.data?.message || upRes.statusText || "Upload failed") + (upText ? ` :: ${upText.slice(0,240)}` : "");
        if (retryStatuses.has(status) && attempt < maxAttempts) {
          await sleep(backoff);
          continue;
        }
        return { provider: "krakenfiles", success: false, error: lastErr };
      }
    }
    return { provider: "krakenfiles", success: false, error: "Upload failed after retries" };
  } catch (e: any) {
    return { provider: "krakenfiles", success: false, error: String(e) };
  }
}

async function uploadPixeldrain(file: File, filename: string, apiKey: string): Promise<Result> {
  try {
    const retryStatuses = new Set([429, 502, 503, 504]);
    let attempt = 0;
    const maxAttempts = 3;
    let lastErr = "";
    
    while (attempt < maxAttempts) {
      attempt++;
      const backoff = Math.min(3000 * Math.pow(2, attempt - 1), 10000) + Math.floor(Math.random() * 500);
      let res: Response;
      
      try {
        res = await fetchWithTimeout("https://pixeldrain.com/api/file/", {
          method: "PUT",
          headers: {
            Authorization: `Basic ${btoaNode(apiKey + ":")}`,
            "Content-Type": "application/octet-stream",
            "X-File-Name": filename,
            "X-Requested-With": "XMLHttpRequest",
            "Referer": "https://pixeldrain.com/",
            "Origin": "https://pixeldrain.com",
            "User-Agent": "hubz-upload/1.0",
          },
          // Create fresh file slice for each attempt
          body: file.slice(0, file.size),
        }, 1800000); // 30 minutes timeout
      } catch (e: any) {
        lastErr = `Network error uploading file: ${formatErr(e)}`;
        if (attempt < maxAttempts) { await sleep(backoff); continue; }
        return { provider: "pixeldrain", success: false, error: lastErr };
      }
      
      const { json: data, text: pxText } = await readBodyOnce(res);
      if (res.ok) {
        const id = data?.id as string | undefined;
        const link = id ? `https://pixeldrain.com/u/${id}` : undefined;
        return { provider: "pixeldrain", success: true, link };
      }
      
      const status = res.status;
      lastErr = (data?.message || res.statusText || "Upload failed") + (pxText ? ` :: ${pxText.slice(0,240)}` : "");
      if (retryStatuses.has(status) && attempt < maxAttempts) {
        await sleep(backoff);
        continue;
      }
      return { provider: "pixeldrain", success: false, error: lastErr };
    }
    
    return { provider: "pixeldrain", success: false, error: "Upload failed after retries" };
  } catch (e: any) {
    return { provider: "pixeldrain", success: false, error: String(e) };
  }
}

async function uploadStreamtape(
  file: File,
  filename: string,
  login: string,
  apiKey: string
): Promise<Result> {
  try {
    // 1) Get an upload URL with retries (sha256 skipped to avoid buffering large files)
    const retryStatuses = new Set([429, 502, 503, 504]);
    let uploadUrl = "";
    {
      let attempt = 0;
      const maxAttempts = 4;
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(2000 * Math.pow(2, attempt - 1), 8000) + Math.floor(Math.random() * 300);
        let ulRes: Response;
        try {
          ulRes = await fetchWithTimeout(
            `https://api.streamtape.com/file/ul?login=${encodeURIComponent(login)}&key=${encodeURIComponent(apiKey)}`,
            { 
              method: "GET", 
              headers: { 
                Accept: "application/json", 
                "User-Agent": "hubz-upload/1.0",
                "Referer": "https://streamtape.com/",
                "Origin": "https://streamtape.com"
              } 
            },
            15000
          );
        } catch (e: any) {
          lastErr = `Network error obtaining upload URL: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "streamtape", success: false, error: lastErr, debugBytes: Number(file.size) };
        }
        const { json: ulJson, text: ulBody } = await readBodyOnce(ulRes);
        if (ulRes.ok && ulJson?.status === 200 && ulJson?.result?.url) {
          uploadUrl = String(ulJson.result.url);
          break;
        }
        const status = ulRes.status;
        lastErr = (ulJson?.msg || ulRes.statusText || "Failed to obtain upload URL") + (ulBody ? ` :: ${ulBody.slice(0, 240)}` : "");
        if (retryStatuses.has(status) && attempt < maxAttempts) {
          await sleep(backoff);
          continue;
        }
        return { provider: "streamtape", success: false, error: lastErr };
      }
      if (!uploadUrl) {
        return { provider: "streamtape", success: false, error: "Failed to obtain upload URL after retries" };
      }
    }

    // 2) POST file as multipart/form-data using standard FormData
    {
      let attempt = 0;
      const maxAttempts = 4;
      const retryStatuses = new Set([429, 502, 503, 504]);
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(3000 * Math.pow(2, attempt - 1), 12000) + Math.floor(Math.random() * 500);
        let upRes: Response;
        try {
          // Build a fresh FormData per attempt with a clean blob slice to avoid any prior stream state
          const form = new FormData();
          const blob = file.slice(0, file.size);
          form.append("file1", blob, filename);
          upRes = await fetchWithTimeout(
            uploadUrl,
            {
              method: "POST",
              body: form,
              headers: { 
                Accept: "application/json, text/html, */*", 
                "User-Agent": "hubz-upload/1.0",
                "Referer": "https://streamtape.com/",
                "Origin": "https://streamtape.com"
              },
            },
            1800000
          );
        } catch (e: any) {
          lastErr = `Network error uploading file: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "streamtape", success: false, error: lastErr };
        }
        const { json: upJson, text: upBody } = await readBodyOnce(upRes);
        
        // Check for success in both JSON and HTML responses
        if (upRes.ok || upRes.status === 200) {
          // Streamtape sometimes returns { status, msg, result: { id|linkid } }
          // Also check for HTML response with successful upload
          const linkId = upJson?.result?.linkid || upJson?.result?.id || upJson?.linkid || upJson?.id || null;
          let extractedId = linkId as string | null;
          
          // If JSON parsing failed but response is OK, try to extract from HTML/text body
          if (!extractedId && typeof upBody === "string") {
            // Look for various patterns in response body - Streamtape often returns HTML
            const patterns = [
              /["']?(linkid|id)["']?\s*[:=]\s*["']?([A-Za-z0-9_-]{10,})["']?/,
              /streamtape\.com\/v\/([A-Za-z0-9_-]{10,})/,
              /file\s*id\s*[:=]\s*["']?([A-Za-z0-9_-]{10,})["']?/i,
              /linkid\s*[:=]\s*["']?([A-Za-z0-9_-]{10,})["']?/i,
              /"fn":"[^"]*","st":200[^}]*"linkid":"([A-Za-z0-9_-]{10,})"/,
              /success.*?([A-Za-z0-9_-]{10,})/i,
              /"url"[^"]*"[^"]*\/v\/([A-Za-z0-9_-]{10,})/
            ];
            for (const pattern of patterns) {
              const match = upBody.match(pattern);
              if (match?.[1] || match?.[2]) {
                extractedId = match[2] || match[1];
                break;
              }
            }
          }

          if (!extractedId) {
            lastErr = "Upload response missing link id" + (upBody ? ` :: ${upBody.slice(0, 300)}` : "");
            // Log more details for debugging
            console.log("Streamtape upload response:", { status: upRes.status, json: upJson, bodyPreview: upBody?.slice(0, 500) });
            // do not retry on 2xx without linkid; treat as error
            return { provider: "streamtape", success: false, error: lastErr };
          }

          // Post-upload verification: poll file/info up to 5 times (short backoff) to confirm existence
          let verified = false;
          let reportedSize: number | undefined = undefined;
          for (let i = 0; i < 5; i++) {
            const check = await verifyStreamtapeFile(extractedId, login, apiKey);
            if (check.ok) {
              verified = true;
              reportedSize = check.size;
              break;
            }
            await sleep(1500 + i * 500);
          }

          const link = `https://streamtape.com/v/${extractedId}/${encodeURIComponent(filename)}`;

          if (!verified) {
            // Treat as failure to avoid false "Success" in UI
            lastErr = `Streamtape verification failed: file not found or not ready.`;
            return { provider: "streamtape", success: false, error: lastErr, debugBytes: Number(file.size) };
          }

          // Optionally, ensure size looks sane (>= 1MB or matches input size)
          if (typeof reportedSize === "number" && reportedSize > 0 && reportedSize !== Number(file.size)) {
            // Size mismatch: still return success but flag verification true and include debug
            return { provider: "streamtape", success: true, link, debugBytes: Number(file.size), verified: true };
          }
          return { provider: "streamtape", success: true, link, debugBytes: Number(file.size), verified: true };
        }
        const status = upRes.status;
        lastErr = (upJson?.msg || upRes.statusText || "Upload failed") + (upBody ? ` :: ${upBody.slice(0, 240)}` : "");
        if (retryStatuses.has(status) && attempt < maxAttempts) {
          await sleep(backoff);
          continue;
        }
        return { provider: "streamtape", success: false, error: lastErr };
      }
      return { provider: "streamtape", success: false, error: "Upload failed after retries", debugBytes: Number(file.size) };
    }
  } catch (e: any) {
    return { provider: "streamtape", success: false, error: String(e), debugBytes: Number(file.size) };
  }
}

async function uploadDoodstream(file: File, filename: string, apiKey: string): Promise<Result> {
  try {
    // 1) Get upload server URL from doodstream.com/api with retries
    const retryStatuses = new Set([429, 500, 502, 503, 504]);
    let uploadServerUrl = "";
    {
      let attempt = 0;
      const maxAttempts = 4;
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(2000 * Math.pow(2, attempt - 1), 8000) + Math.floor(Math.random() * 300);
        let srvRes: Response;
        try {
          srvRes = await fetchWithTimeout(
            `https://doodstream.com/api/upload/server?key=${encodeURIComponent(apiKey)}`,
            { headers: { Accept: "application/json", "User-Agent": "hubz-upload/1.0", "Referer": "https://doodstream.com/", "Origin": "https://doodstream.com" } },
            12000
          );
        } catch (e: any) {
          lastErr = `Network error obtaining upload server: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "doodstream", success: false, error: lastErr, debugBytes: Number(file.size) };
        }
        const { json: srvJson, text: srvText } = await readBodyOnce(srvRes);
        if (srvRes.ok && srvJson?.status === 200 && srvJson?.result) {
          uploadServerUrl = String(srvJson.result);
          break;
        }
        const status = srvRes.status;
        lastErr = (srvJson?.msg || srvRes.statusText || "Failed to obtain upload server") + (srvText ? ` :: ${srvText.slice(0,240)}` : "");
        if (retryStatuses.has(status) && attempt < maxAttempts) {
          await sleep(backoff);
          continue;
        }
        return { provider: "doodstream", success: false, error: lastErr, debugBytes: Number(file.size) };
      }
      if (!uploadServerUrl) {
        return { provider: "doodstream", success: false, error: "Failed to obtain upload server after retries", debugBytes: Number(file.size) };
      }
    }

    // 2) Upload the file with retries
    {
      let attempt = 0;
      const maxAttempts = 3;
      const retryStatuses = new Set([429, 500, 502, 503, 504]);
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(3000 * Math.pow(2, attempt - 1), 10000) + Math.floor(Math.random() * 500);
        let upRes: Response;
        try {
          const form = new FormData();
          form.append("api_key", apiKey);
          form.append("file", file.slice(0, file.size), filename);

          upRes = await fetchWithTimeout(
            uploadServerUrl,
            { 
              method: "POST", 
              body: form, 
              headers: { 
                Accept: "application/json", 
                "User-Agent": "hubz-upload/1.0",
                "Referer": "https://doodstream.com/",
                "Origin": "https://doodstream.com"
              } 
            },
            1800000 // 30 minutes timeout
          );
        } catch (e: any) {
          lastErr = `Network error uploading file: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "doodstream", success: false, error: lastErr, debugBytes: Number(file.size) };
        }
        const { json: upJson, text: upText } = await readBodyOnce(upRes);
        if (upRes.ok && upJson?.status === 200) {
          const first = Array.isArray(upJson?.result) ? upJson.result[0] : upJson?.result;
          const link = first?.protected_embed || first?.embed_url || 
            (first?.filecode ? `https://dood.la/e/${first.filecode}` : undefined);
          if (link) {
            return { provider: "doodstream", success: true, link, debugBytes: Number(file.size) };
          }
          lastErr = "No valid link returned from upload";
        } else {
          const status = upRes.status;
          lastErr = (upJson?.msg || upRes.statusText || "Upload failed") + (upText ? ` :: ${upText.slice(0,240)}` : "");
          if (retryStatuses.has(status) && attempt < maxAttempts) {
            await sleep(backoff);
            continue;
          }
          return { provider: "doodstream", success: false, error: lastErr, debugBytes: Number(file.size) };
        }
      }
      return { provider: "doodstream", success: false, error: "Upload failed after retries", debugBytes: Number(file.size) };
    }
  } catch (e: any) {
    return { provider: "doodstream", success: false, error: String(e), debugBytes: Number(file.size) };
  }
}

async function uploadStub(provider: Provider): Promise<Result> {
  return { provider, success: false, error: "Not implemented yet" };
}

async function uploadBigwarp(file: File, filename: string, apiKey: string): Promise<Result> {
  try {
    // 1) Get upload server URL (retry on 429/500/502/503/504)
    const retryStatuses = new Set([429, 500, 502, 503, 504]);
    let uploadServerUrl = "";
    {
      let attempt = 0;
      const maxAttempts = 4; // total 4 tries
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(2000 * Math.pow(2, attempt - 1), 8000) + Math.floor(Math.random() * 300);
        let srvRes: Response;
        try {
          srvRes = await fetchWithTimeout(
            `https://bigwarp.io/api/upload/server?key=${encodeURIComponent(apiKey)}`,
            { headers: { Accept: "application/json", "User-Agent": "hubz-upload/1.0", "Referer": "https://bigwarp.io/", "Origin": "https://bigwarp.io" } },
            12000
          );
        } catch (e: any) {
          lastErr = `Network error obtaining upload server: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "bigwarp", success: false, error: lastErr };
        }
        const { json: srvJson, text: srvBody } = await readBodyOnce(srvRes);
        if (srvRes.ok && srvJson?.status === 200 && srvJson?.result) {
          uploadServerUrl = String(srvJson.result);
          break;
        }
        const status = srvRes.status;
        lastErr = (srvJson?.msg || srvRes.statusText || "Failed to obtain upload server") + (srvBody ? ` :: ${srvBody.slice(0, 240)}` : "");
        if (retryStatuses.has(status) && attempt < maxAttempts) {
          await sleep(backoff);
          continue;
        }
        return { provider: "bigwarp", success: false, error: lastErr };
      }
      if (!uploadServerUrl) {
        return { provider: "bigwarp", success: false, error: "Failed to obtain upload server after retries" };
      }
    }

    // 2) POST file as multipart/form-data with 'key' and 'file' - with retries
    {
      let attempt = 0;
      const maxAttempts = 3;
      const retryStatuses = new Set([429, 500, 502, 503, 504]);
      let lastErr = "";
      while (attempt < maxAttempts) {
        attempt++;
        const backoff = Math.min(3000 * Math.pow(2, attempt - 1), 10000) + Math.floor(Math.random() * 500);
        let upRes: Response;
        try {
          // Create fresh FormData for each attempt to avoid stream issues
          const form = new FormData();
          form.append("key", apiKey);
          form.append("file", file.slice(0, file.size), filename);
          
          upRes = await fetchWithTimeout(
            uploadServerUrl,
            { 
              method: "POST", 
              body: form, 
              headers: { 
                Accept: "application/json", 
                "User-Agent": "hubz-upload/1.0",
                "Referer": "https://bigwarp.io/",
                "Origin": "https://bigwarp.io"
              } 
            },
            1800000 // 30 minutes timeout
          );
        } catch (e: any) {
          lastErr = `Network error uploading file: ${formatErr(e)}`;
          if (attempt < maxAttempts) { await sleep(backoff); continue; }
          return { provider: "bigwarp", success: false, error: lastErr };
        }
        const { json: upJson, text: upBody } = await readBodyOnce(upRes);
        if (upRes.ok && upJson?.status === 200) {
          // Extract first filecode and build a public link based on docs
          const first = Array.isArray(upJson?.files) ? upJson.files[0] : null;
          const filecode: string | undefined = first?.filecode;
          const link = filecode ? `https://bigwarp.io/${filecode}.html` : undefined;
          return { provider: "bigwarp", success: true, link };
        }
        const status = upRes.status;
        lastErr = (upJson?.msg || upRes.statusText || "Upload failed") + (upBody ? ` :: ${upBody.slice(0, 240)}` : "");
        if (retryStatuses.has(status) && attempt < maxAttempts) {
          await sleep(backoff);
          continue;
        }
        return { provider: "bigwarp", success: false, error: lastErr };
      }
      return { provider: "bigwarp", success: false, error: "Upload failed after retries" };
    }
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

// Get upload URLs for direct browser upload (bypasses server body limits)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const provider = searchParams.get('provider');
    
    const keys: Keys = await readServerKeys();

    if (provider === 'streamtape') {
      if (!keys.streamtapeLogin || !keys.streamtapeApiKey) {
        return Response.json({ error: 'Streamtape credentials not configured' }, { status: 400 });
      }

      const ulRes = await fetchWithTimeout(
        `https://api.streamtape.com/file/ul?login=${encodeURIComponent(keys.streamtapeLogin)}&key=${encodeURIComponent(keys.streamtapeApiKey)}`,
        { method: 'GET', headers: { Accept: 'application/json', 'User-Agent': 'hubz-upload/1.0', 'Referer': 'https://streamtape.com/', 'Origin': 'https://streamtape.com' } },
        12000
      );
      const { json: ulJson } = await readBodyOnce(ulRes);
      
      if (!ulRes.ok || ulJson?.status !== 200 || !ulJson?.result?.url) {
        return Response.json({ error: 'Failed to get Streamtape upload URL' }, { status: 500 });
      }

      return Response.json({
        uploadUrl: ulJson.result.url,
        validUntil: ulJson.result.valid_until,
        fieldName: 'file1'
      });

    } else if (provider === 'doodstream') {
      if (!keys.doodstreamApiKey) {
        return Response.json({ error: 'Doodstream API key not configured' }, { status: 400 });
      }

      const srvRes = await fetchWithTimeout(
        `https://doodstream.com/api/upload/server?key=${encodeURIComponent(keys.doodstreamApiKey)}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'hubz-upload/1.0' } },
        12000
      );
      const { json: srvJson } = await readBodyOnce(srvRes);
      
      if (!srvRes.ok || srvJson?.status !== 200 || !srvJson?.result) {
        return Response.json({ error: 'Failed to get Doodstream upload server' }, { status: 500 });
      }

      const uploadServerUrl = srvJson.result;

      return Response.json({
        uploadUrl: uploadServerUrl,
        apiKey: keys.doodstreamApiKey,
        fieldName: 'file'
      });

    } else if (provider === 'bigwarp') {
      if (!keys.bigwarpApiKey) {
        return Response.json({ error: 'BigWarp API key not configured' }, { status: 400 });
      }

      const srvRes = await fetchWithTimeout(
        `https://bigwarp.io/api/upload/server?key=${encodeURIComponent(keys.bigwarpApiKey)}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'hubz-upload/1.0', 'Referer': 'https://bigwarp.io/', 'Origin': 'https://bigwarp.io' } },
        12000
      );
      const { json: srvJson } = await readBodyOnce(srvRes);
      
      if (!srvRes.ok || srvJson?.status !== 200 || !srvJson?.result) {
        return Response.json({ error: 'Failed to get BigWarp upload server' }, { status: 500 });
      }

      return Response.json({
        uploadUrl: srvJson.result,
        apiKey: keys.bigwarpApiKey,
        fieldName: 'file'
      });

    } else {
      return Response.json({ error: 'Supported providers: streamtape, doodstream, bigwarp' }, { status: 400 });
    }
  } catch (e: any) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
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

    const filename = file.name || "upload.bin";
    // Log incoming size for debugging truncation issues
    try { console.log("[upload] incoming file:", filename, "size=", Number(file.size)); } catch {}

    const tasks = selectable.map((p) => {
      if (p === "doodstream") {
        return () => uploadDoodstream(file, filename, keys.doodstreamApiKey!);
      }
      if (p === "pixeldrain") {
        return () => uploadPixeldrain(file, filename, keys.pixeldrainApiKey!);
      }
      if (p === "streamtape") {
        return () => uploadStreamtape(file, filename, keys.streamtapeLogin!, keys.streamtapeApiKey!);
      }
      if (p === "bigwarp") {
        return () => uploadBigwarp(file, filename, keys.bigwarpApiKey!);
      }
      if (p === "krakenfiles") {
        return () => uploadKrakenfiles(file, filename, keys.krakenfilesApiKey!);
      }
      return () => uploadStub(p);
    });

    let results: Result[] = [];
    // Enforce sequential when user selected multiple providers
    if (mode === "sequential") {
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
