import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { userSessions } from "../../../../db/schema";
import {
  expiredSessionCookie,
  hashSessionToken,
  sessionTokenFromRequest,
} from "../../../pin-auth";

export async function POST(request: Request) {
  const token = await sessionTokenFromRequest(request);
  if (token) {
    try {
      const db = getDb();
      await db
        .delete(userSessions)
        .where(eq(userSessions.tokenHash, await hashSessionToken(token)));
    } catch (error) {
      console.error("Failed to delete session", error);
    }
  }

  return Response.json(
    { ok: true },
    {
      headers: {
        "set-cookie": expiredSessionCookie(request.url),
      },
    },
  );
}
