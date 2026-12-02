import { NextResponse } from "next/server";
import { db } from "../../../../../lib/db";

function tokenFrom(request: Request) {
  return request.headers.get("cookie")?.match(/(?:^|;\s*)satu_session=([^;]+)/)?.[1];
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = tokenFrom(request);
  const { id } = await context.params;
  if (!token) return NextResponse.json({ message: "Silakan login terlebih dahulu." }, { status: 401 });

  const workId = Number(id);
  const { rows: users } = await db.query(
    "SELECT user_id FROM sessions WHERE token = $1 AND expires_at > NOW() LIMIT 1",
    [token],
  );
  const user = users[0] as { user_id: number } | undefined;
  if (!user) return NextResponse.json({ message: "Session tidak valid." }, { status: 401 });

  const { rows: existing } = await db.query(
    "SELECT id FROM work_likes WHERE work_id = $1 AND user_id = $2 LIMIT 1",
    [workId, user.user_id],
  );
  if (existing.length) {
    await db.query(
      "DELETE FROM work_likes WHERE work_id = $1 AND user_id = $2",
      [workId, user.user_id],
    );
  } else {
    await db.query(
      "INSERT INTO work_likes (work_id, user_id) VALUES ($1, $2)",
      [workId, user.user_id],
    );
  }

  const { rows: countRows } = await db.query(
    "SELECT COUNT(*) AS total FROM work_likes WHERE work_id = $1",
    [workId],
  );
  return NextResponse.json({ liked: existing.length === 0, likes: Number(countRows[0].total) });
}
