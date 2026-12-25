import { endSession, sameOrigin, bad } from "@/lib/server/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("bad origin", 403);
  await endSession();
  return Response.json({ ok: true });
}
