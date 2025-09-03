import { NextRequest } from "next/server";
import { readKeys, writeKeys, type Keys } from "@/lib/server/settings";

export const runtime = "nodejs";

export async function GET() {
  const keys = await readKeys();
  return Response.json(keys);
}

export async function POST(req: NextRequest) {
  try {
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
    await writeKeys(keys);
    return Response.json({ ok: true });
  } catch (e: any) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
