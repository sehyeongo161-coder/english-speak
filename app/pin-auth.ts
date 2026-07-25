import { and, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "../db";
import { appUsers, userSessions } from "../db/schema";

export const SESSION_COOKIE = "speak30_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const PIN_HASH_ITERATIONS = 100_000;

export type PinUser = {
  id: string;
  username: string;
};

function parseCookie(header: string | null, name: string) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) return decodeURIComponent(valueParts.join("="));
  }
  return null;
}

export function normalizeUsername(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function usernameKey(value: string) {
  return normalizeUsername(value).toLocaleLowerCase("ko-KR");
}

export function isValidUsername(value: string) {
  const normalized = normalizeUsername(value);
  return (
    normalized.length >= 2 &&
    normalized.length <= 16 &&
    /^[\p{L}\p{N} _-]+$/u.test(normalized)
  );
}

export function isValidPin(value: string) {
  return /^\d{4}$/.test(value);
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlToBytes(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function hashPin(pin: string, salt: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: base64UrlToBytes(salt),
      iterations: PIN_HASH_ITERATIONS,
    },
    key,
    256,
  );
  return bytesToBase64Url(new Uint8Array(bits));
}

export async function hashSessionToken(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return bytesToBase64Url(new Uint8Array(digest));
}

export function secureEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

export function sessionCookie(token: string, requestUrl: string) {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function expiredSessionCookie(requestUrl: string) {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export async function sessionTokenFromRequest(request?: Request) {
  const cookieHeader = request
    ? request.headers.get("cookie")
    : (await headers()).get("cookie");
  return parseCookie(cookieHeader, SESSION_COOKIE);
}

export async function getPinUser(request?: Request): Promise<PinUser | null> {
  const token = await sessionTokenFromRequest(request);
  if (!token) return null;

  const tokenHash = await hashSessionToken(token);
  const now = new Date().toISOString();
  const db = getDb();
  const [row] = await db
    .select({
      id: appUsers.id,
      username: appUsers.username,
    })
    .from(userSessions)
    .innerJoin(appUsers, eq(userSessions.userId, appUsers.id))
    .where(
      and(
        eq(userSessions.tokenHash, tokenHash),
        gt(userSessions.expiresAt, now),
      ),
    )
    .limit(1);

  return row ?? null;
}
