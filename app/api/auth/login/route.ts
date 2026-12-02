import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { db } from "../../../../lib/db";

export async function POST(request: Request) {
  try {
    const { username, password } = await request.json();
    const cleanUsername = String(username || "").trim();
    const { rows } = await db.query(
      "SELECT id, username, password_hash FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1",
      [cleanUsername],
    );
    const user = rows[0] as { id: number; username: string; password_hash: string } | undefined;

    if (!user || !(await bcrypt.compare(String(password || ""), user.password_hash))) {
      return NextResponse.json({ message: "Username atau password salah." }, { status: 401 });
    }

    const token = crypto.randomBytes(32).toString("hex");
    await db.query(
      "INSERT INTO sessions (user_id, token, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')",
      [user.id, token],
    );
    const response = NextResponse.json({ message: "Login berhasil." });
    response.cookies.set("satu_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    return response;
  } catch (error) {
    console.error(error);
    return NextResponse.json({ message: "Database belum siap atau konfigurasi salah." }, { status: 500 });
  }
}
