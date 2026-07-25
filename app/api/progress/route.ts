import { and, eq } from "drizzle-orm";
import { getPinUser } from "../../pin-auth";
import { getDb } from "../../../db";
import { userProgress } from "../../../db/schema";

const validStatuses = new Set(["again", "hard", "known"]);

function errorResponse(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function GET(request: Request) {
  const user = await getPinUser(request);
  if (!user) return errorResponse("로그인이 필요합니다.", 401);

  try {
    const db = getDb();
    const rows = await db
      .select({
        day: userProgress.day,
        wordId: userProgress.wordId,
        status: userProgress.status,
        updatedAt: userProgress.updatedAt,
      })
      .from(userProgress)
      .where(eq(userProgress.userId, user.id));

    return Response.json({ progress: rows });
  } catch (error) {
    console.error("Failed to load progress", error);
    return errorResponse("진도 정보를 불러오지 못했습니다.", 500);
  }
}

export async function POST(request: Request) {
  const user = await getPinUser(request);
  if (!user) return errorResponse("로그인이 필요합니다.", 401);

  let body: { day?: number; wordId?: string; status?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return errorResponse("잘못된 요청입니다.");
  }

  const day = Number(body.day);
  const wordId = body.wordId?.trim() ?? "";
  const status = body.status?.trim() ?? "";

  if (
    !Number.isInteger(day) ||
    day < 1 ||
    day > 30 ||
    !/^d\d{2}-\d{2}$/.test(wordId) ||
    !wordId.startsWith(`d${String(day).padStart(2, "0")}-`) ||
    !validStatuses.has(status)
  ) {
    return errorResponse("유효하지 않은 학습 정보입니다.");
  }

  try {
    const db = getDb();
    const updatedAt = new Date().toISOString();
    await db
      .insert(userProgress)
      .values({
        userId: user.id,
        day,
        wordId,
        status: status as "again" | "hard" | "known",
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [userProgress.userId, userProgress.wordId],
        set: {
          day,
          status: status as "again" | "hard" | "known",
          updatedAt,
        },
      });

    return Response.json({ ok: true, updatedAt });
  } catch (error) {
    console.error("Failed to save progress", error);
    return errorResponse("진도를 저장하지 못했습니다.", 500);
  }
}

export async function DELETE(request: Request) {
  const user = await getPinUser(request);
  if (!user) return errorResponse("로그인이 필요합니다.", 401);

  const url = new URL(request.url);
  const day = Number(url.searchParams.get("day"));
  if (!Number.isInteger(day) || day < 1 || day > 30) {
    return errorResponse("유효하지 않은 Day입니다.");
  }

  try {
    const db = getDb();
    await db
      .delete(userProgress)
      .where(
        and(
          eq(userProgress.userId, user.id),
          eq(userProgress.day, day),
        ),
      );
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Failed to reset progress", error);
    return errorResponse("Day 진도를 초기화하지 못했습니다.", 500);
  }
}
