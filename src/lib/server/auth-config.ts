import { promises as fs } from "fs";
import path from "path";

const PROJECT_ROOT = process.cwd();
const AUTH_DIR = path.join(PROJECT_ROOT, ".hubz");
const AUTH_FILE = path.join(AUTH_DIR, "auth.json");

export type AuthConfig = {
  username: string;
  password: string; // plaintext for local dev; replace with hash for production
};

async function ensureAuthDir() {
  await fs.mkdir(AUTH_DIR, { recursive: true });
}

async function exists(p: string) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

export async function readAuthConfig(): Promise<AuthConfig> {
  if (await exists(AUTH_FILE)) {
    try {
      const raw = await fs.readFile(AUTH_FILE, "utf8");
      const data = JSON.parse(raw) as Partial<AuthConfig>;
      if (data && data.username && data.password) {
        return { username: data.username, password: data.password };
      }
    } catch {}
  }
  // default fallback for local usage
  return {
    username: process.env.ADMIN_USERNAME || "admin",
    password: process.env.ADMIN_PASSWORD || "admin",
  };
}

export async function writeAuthConfig(cfg: AuthConfig) {
  await ensureAuthDir();
  await fs.writeFile(AUTH_FILE, JSON.stringify(cfg, null, 2), "utf8");
  try {
    await fs.chmod(AUTH_FILE, 0o600);
  } catch {}
}

export const authPaths = { AUTH_DIR, AUTH_FILE };
