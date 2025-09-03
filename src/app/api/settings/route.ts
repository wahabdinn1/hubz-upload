import { NextRequest } from "next/server";
import { readKeys, writeKeys, type Keys } from "@/lib/server/settings";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";

// Helper functions for per-user settings
async function getUserKeysPath(username: string) {
  const userKeysDir = path.join(process.cwd(), '.hubz', 'users');
  await fs.mkdir(userKeysDir, { recursive: true });
  return path.join(userKeysDir, `${username}-keys.json`);
}

async function readUserKeys(username: string): Promise<Keys> {
  try {
    const userKeysPath = await getUserKeysPath(username);
    const data = await fs.readFile(userKeysPath, 'utf-8');
    return JSON.parse(data);
  } catch {
    // Return empty keys if file doesn't exist
    return {
      doodstreamApiKey: undefined,
      streamtapeLogin: undefined,
      streamtapeApiKey: undefined,
      bigwarpApiKey: undefined,
      pixeldrainApiKey: undefined,
      krakenfilesApiKey: undefined,
    };
  }
}

async function writeUserKeys(username: string, keys: Keys): Promise<void> {
  const userKeysPath = await getUserKeysPath(username);
  await fs.writeFile(userKeysPath, JSON.stringify(keys, null, 2));
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.name) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const keys = await readUserKeys(session.user.name);
    return Response.json(keys);
  } catch (e) {
    // Fallback to global keys for backward compatibility
    const keys = await readKeys();
    return Response.json(keys);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.name) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as Partial<Keys>;
    if (!body || typeof body !== "object") {
      return Response.json({ error: "Invalid body" }, { status: 400 });
    }
    
    // allowlist fields
    const keys: Keys = {
      doodstreamApiKey: body.doodstreamApiKey || undefined,
      streamtapeLogin: body.streamtapeLogin || undefined,
      streamtapeApiKey: body.streamtapeApiKey || undefined,
      bigwarpApiKey: body.bigwarpApiKey || undefined,
      pixeldrainApiKey: body.pixeldrainApiKey || undefined,
      krakenfilesApiKey: body.krakenfilesApiKey || undefined,
    };
    
    // Save to user-specific keys file
    await writeUserKeys(session.user.name, keys);
    return Response.json({ ok: true });
  } catch (e: unknown) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
