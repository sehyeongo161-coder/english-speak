"use client";

import { FormEvent, useState } from "react";

type AuthIntent = "login" | "signup";

export function PinLogin() {
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submittingIntent, setSubmittingIntent] =
    useState<AuthIntent | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const intent: AuthIntent =
      submitter instanceof HTMLButtonElement &&
      submitter.dataset.intent === "signup"
        ? "signup"
        : "login";

    setError(null);
    setSubmittingIntent(intent);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, pin, intent }),
      });
      const data = (await response.json()) as {
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "로그인하지 못했어요.");
        return;
      }
      window.location.reload();
    } catch {
      setError("연결 상태를 확인하고 다시 시도해 주세요.");
    } finally {
      setSubmittingIntent(null);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-brand-panel">
        <div className="login-brand">
          <span className="brand-mark">S</span>
          <span>
            <strong>SPEAK30</strong>
            <small>ACTIVE VOCABULARY</small>
          </span>
        </div>
        <div className="login-copy">
          <span>30 DAYS · 300 WORDS</span>
          <h1>
            아는 단어를
            <br />
            <em>말하는 단어로.</em>
          </h1>
          <p>
            두 사람이 각자의 이름과 PIN으로 로그인하고, 서로 다른 학습
            진도를 이어 갑니다.
          </p>
        </div>
        <div className="login-card-art" aria-hidden="true">
          <div className="art-card art-card-back" />
          <div className="art-card art-card-front">
            <small>verb</small>
            <strong>SPEAK</strong>
            <span>말하다</span>
            <i />
          </div>
        </div>
      </section>

      <section className="login-form-panel">
        <form className="pin-form" onSubmit={submit}>
          <span className="eyebrow">TWO PERSON STUDY</span>
          <h2>로그인 또는 회원가입</h2>
          <p className="pin-intro">
            등록된 사용자는 로그인하고, 처음 사용하는 이름은 회원가입해
            주세요.
          </p>

          <label>
            <span>사용자 이름</span>
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              maxLength={16}
              placeholder="예: 민지"
              required
            />
          </label>

          <label>
            <span>4자리 PIN</span>
            <input
              type="password"
              value={pin}
              onChange={(event) =>
                setPin(event.target.value.replace(/\D/g, "").slice(0, 4))
              }
              inputMode="numeric"
              autoComplete="current-password"
              pattern="\d{4}"
              maxLength={4}
              placeholder="••••"
              aria-describedby="pin-help"
              required
            />
          </label>
          <small id="pin-help">
            숫자 4자리 · 연속 5회 오류 시 15분간 잠깁니다.
          </small>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <div className="auth-actions">
            <button
              className="login-submit"
              type="submit"
              data-intent="login"
              disabled={submittingIntent !== null}
            >
              {submittingIntent === "login" ? "로그인 중..." : "로그인"}
            </button>
            <button
              className="signup-submit"
              type="submit"
              data-intent="signup"
              disabled={submittingIntent !== null}
            >
              {submittingIntent === "signup" ? "가입 중..." : "회원가입"}
            </button>
          </div>

          <div className="login-note">
            <strong>사용자는 최대 2명</strong>
            <span>PIN 원문은 저장하지 않으며, 사용자별 진도는 분리됩니다.</span>
          </div>
        </form>
      </section>
    </main>
  );
}
