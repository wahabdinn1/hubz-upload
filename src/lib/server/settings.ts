import { promises as fs } from "fs";
import path from "path";
import os from "os";

export type Keys = {
  doodstreamApiKey?: string;
  streamtapeLogin?: string;
  streamtapeApiKey?: string;
  bigwarpApiKey?: string;
  pixeldrainApiKey?: string;
  krakenfilesApiKey?: string;
};

// New project-root storage (preferred)
const PROJECT_ROOT = process.cwd();
const CONFIG_DIR = path.join(PROJECT_ROOT, ".hubz");
const CONFIG_FILE = path.join(CONFIG_DIR, "keys.json");

// Legacy home config (for migration)
const LEGACY_CONFIG_DIR = path.join(os.homedir(), ".config", "hubz-upload");
const LEGACY_CONFIG_FILE = path.join(LEGACY_CONFIG_DIR, "keys.json");

async function ensureConfigDir() {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
}

async function exists(p: string) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

function normalizeKeys(input: Keys | undefined | null): Keys {
  const out: Keys = {};
  if (!input) return out;
  for (const k of Object.keys(input) as (keyof Keys)[]) {
    const v = input[k];
    if (typeof v === "string") out[k] = v.trim();
  }
  return out;
}

export async function readKeys(): Promise<Keys> {
  // 1) Try project-root file
  if (await exists(CONFIG_FILE)) {
    try {
      const buf = await fs.readFile(CONFIG_FILE, "utf8");
      const data = JSON.parse(buf) as Keys;
      return normalizeKeys(data);
    } catch {
      // fall through to legacy
    }
  }
  // 2) Try legacy home config and migrate if found
  if (await exists(LEGACY_CONFIG_FILE)) {
    try {
      const buf = await fs.readFile(LEGACY_CONFIG_FILE, "utf8");
      const data = JSON.parse(buf) as Keys;
      // attempt migration to project-root
      try {
        await writeKeys(data);
      } catch {}
      return normalizeKeys(data);
    } catch {
      // ignore
    }
  }
  // 3) Nothing found
  return {};
}

export async function writeKeys(keys: Keys) {
  await ensureConfigDir();
  const sanitized = normalizeKeys(keys);
  await fs.writeFile(CONFIG_FILE, JSON.stringify(sanitized, null, 2), "utf8");
  try {
    await fs.chmod(CONFIG_FILE, 0o600);
  } catch {
    // ignore on non-POSIX FS
  }
}

export const paths = { CONFIG_DIR, CONFIG_FILE, LEGACY_CONFIG_DIR, LEGACY_CONFIG_FILE };
