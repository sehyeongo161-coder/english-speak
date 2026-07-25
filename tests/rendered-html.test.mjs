import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("ships the finished SPEAK30 product instead of starter content", async () => {
  const [page, layout, app, login, authRoute, pinAuth, css, words] =
    await Promise.all([
      readFile(new URL("app/page.tsx", root), "utf8"),
      readFile(new URL("app/layout.tsx", root), "utf8"),
      readFile(new URL("app/vocab-app.tsx", root), "utf8"),
      readFile(new URL("app/pin-login.tsx", root), "utf8"),
      readFile(new URL("app/api/auth/login/route.ts", root), "utf8"),
      readFile(new URL("app/pin-auth.ts", root), "utf8"),
      readFile(new URL("app/globals.css", root), "utf8"),
      readFile(new URL("app/words.ts", root), "utf8"),
    ]);

  assert.match(page, /getPinUser/);
  assert.match(page, /PinLogin/);
  assert.match(layout, /SPEAK30/);
  assert.match(app, /30 DAYS · 300 WORDS/);
  assert.match(app, /Day 학습률 초기화/);
  assert.match(app, /key={currentWord\.id}/);
  assert.match(app, /completedPass/);
  assert.match(app, /전체 Day 보기/);
  assert.match(css, /\.flashcard\.flipped/);
  assert.match(css, /\.pin-form/);
  assert.match(login, /data-intent="login"/);
  assert.match(login, /data-intent="signup"/);
  assert.match(authRoute, /intent === "signup"/);
  assert.match(pinAuth, /PIN_HASH_ITERATIONS = 100_000/);
  assert.doesNotMatch(pinAuth, /120_000/);
  assert.doesNotMatch(
    page + layout + app,
    /codex-preview|SkeletonPreview|signin-with-chatgpt/,
  );

  const vocabularyRows = words.match(/^\s+"[^"\n]+\|[^"\n]+",?\s*$/gm) ?? [];
  assert.equal(vocabularyRows.length, 300);
});
