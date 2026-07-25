import { count, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { appUsers, userSessions } from "../../../../db/schema";
import {
  SESSION_MAX_AGE_SECONDS,
  hashPin,
  hashSessionToken,
  isValidPin,
  isValidUsername,
  normalizeUsername,
  randomToken,
  secureEqual,
  sessionCookie,
  usernameKey,
} from "../../../pin-auth";

const MAX_USERS = 2;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function json(
  body: Record<string, unknown>,
  status = 200,
  headers?: HeadersInit,
) {
  return Response.json(body, { status, headers });
}

async function createSession(userId: string, requestUrl: string) {
  const token = randomToken();
  const tokenHash = await hashSessionToken(token);
  const expiresAt = new Date(
    Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  ).toISOString();
  const db = getDb();
  await db.insert(userSessions).values({ tokenHash, userId, expiresAt });
  return sessionCookie(token, requestUrl);
}

export async function POST(request: Request) {
  let body: {
    username?: string;
    pin?: string;
    intent?: "login" | "signup";
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "잘못된 요청입니다." }, 400);
  }

  const username = normalizeUsername(body.username ?? "");
  const pin = body.pin ?? "";
  const intent = body.intent;
  if (intent !== "login" && intent !== "signup") {
    return json({ error: "로그인 또는 회원가입을 선택해 주세요." }, 400);
  }
  if (!isValidUsername(username)) {
    return json(
      {
        error:
          "사용자 이름은 한글·영문·숫자로 2-16자까지 입력해 주세요.",
      },
      400,
    );
  }
  if (!isValidPin(pin)) {
    return json({ error: "PIN은 숫자 4자리로 입력해 주세요." }, 400);
  }

  try {
    const db = getDb();
    const key = usernameKey(username);
    const [existing] = await db
      .select()
      .from(appUsers)
      .where(eq(appUsers.usernameKey, key))
      .limit(1);

    if (intent === "signup") {
      if (existing) {
        return json(
          {
            error: "이미 등록된 사용자 이름이에요. 로그인 버튼을 눌러 주세요.",
          },
          409,
        );
      }

      const [{ value: userCount }] = await db
        .select({ value: count() })
        .from(appUsers);
      if (userCount >= MAX_USERS) {
        return json(
          {
            error:
              "사용자 2명이 모두 등록됐어요. 등록된 이름으로 로그인해 주세요.",
          },
          409,
        );
      }

      const salt = randomToken(18);
      const pinHash = await hashPin(pin, salt);
      const userId = crypto.randomUUID();
      await db.insert(appUsers).values({
        id: userId,
        username,
        usernameKey: key,
        pinHash,
        pinSalt: salt,
      });
      const cookie = await createSession(userId, request.url);
      return json(
        { ok: true, created: true, username },
        201,
        { "set-cookie": cookie },
      );
    }

    if (!existing) {
      return json(
        {
          error: "등록되지 않은 사용자 이름이에요. 먼저 회원가입해 주세요.",
        },
        401,
      );
    }

    const lockedUntil = existing.lockedUntil
      ? new Date(existing.lockedUntil).getTime()
      : 0;
    if (lockedUntil > Date.now()) {
      const minutes = Math.max(
        1,
        Math.ceil((lockedUntil - Date.now()) / 60_000),
      );
      return json(
        {
          error: `PIN을 여러 번 잘못 입력했어요. ${minutes}분 후 다시 시도해 주세요.`,
        },
        429,
      );
    }

    const enteredHash = await hashPin(pin, existing.pinSalt);
    if (!secureEqual(enteredHash, existing.pinHash)) {
      const failures =
        lockedUntil > 0 && lockedUntil <= Date.now()
          ? 1
          : existing.failedAttempts + 1;
      const shouldLock = failures >= MAX_FAILED_ATTEMPTS;
      const nextLock = shouldLock
        ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
        : null;
      await db
        .update(appUsers)
        .set({
          failedAttempts: shouldLock ? MAX_FAILED_ATTEMPTS : failures,
          lockedUntil: nextLock,
        })
        .where(eq(appUsers.id, existing.id));

      return json(
        {
          error: shouldLock
            ? `PIN을 여러 번 잘못 입력했어요. ${LOCK_MINUTES}분 동안 잠겼습니다.`
            : "사용자 이름 또는 PIN이 맞지 않아요.",
        },
        shouldLock ? 429 : 401,
      );
    }

    await db
      .update(appUsers)
      .set({ failedAttempts: 0, lockedUntil: null })
      .where(eq(appUsers.id, existing.id));
    const cookie = await createSession(existing.id, request.url);
    return json(
      { ok: true, created: false, username: existing.username },
      200,
      { "set-cookie": cookie },
    );
  } catch (error) {
    console.error("PIN login failed", error);
    return json(
      { error: "로그인 정보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요." },
      500,
    );
  }
}
