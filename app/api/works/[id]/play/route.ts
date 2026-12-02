import { NextResponse } from "next/server";
import { db } from "../../../../../lib/db";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = request.headers.get("cookie")?.match(/(?:^|;\s*)satu_session=([^;]+)/)?.[1];
  if (!token) return NextResponse.json({ message: "Silakan login terlebih dahulu." }, { status: 401 });

  const { rows: sessions } = await db.query(
    "SELECT user_id FROM sessions WHERE token = $1 AND expires_at > NOW() LIMIT 1",
    [token],
  );
  if (!sessions.length) {
    return NextResponse.json({ message: "Session tidak valid." }, { status: 401 });
  }

  const { id } = await context.params;
  const workId = Number(id);
  const result = await db.query(
    "UPDATE works SET play_count = play_count + 1 WHERE id = $1",
    [workId],
  );
  if (result.rowCount === 0) {
    return NextResponse.json({ message: "Karya tidak ditemukan." }, { status: 404 });
  }

  const { rows: works } = await db.query("SELECT play_count FROM works WHERE id = $1", [workId]);
  return NextResponse.json({ plays: Number(works[0]?.play_count || 0) });
}
