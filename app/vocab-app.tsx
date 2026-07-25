"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { studyDays, totalWordCount, type StudyDay } from "./words";

type Status = "again" | "hard" | "known";
type ProgressMap = Record<string, Status>;
type User = { displayName: string; username: string };

const statusMeta: Record<
  Status,
  { label: string; shortLabel: string; helper: string }
> = {
  again: { label: "모름", shortLabel: "1", helper: "다시 볼 단어" },
  hard: { label: "헷갈림", shortLabel: "2", helper: "조금 더 연습" },
  known: { label: "앎", shortLabel: "3", helper: "바로 말할 수 있음" },
};

function initials(name: string) {
  const compact = name.trim();
  if (!compact) return "U";
  if (compact.includes("@")) return compact.slice(0, 1).toUpperCase();
  return compact
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function dayStats(day: StudyDay, progress: ProgressMap) {
  const statuses = day.words
    .map((word) => progress[word.id])
    .filter(Boolean) as Status[];
  const reviewed = statuses.length;
  const known = statuses.filter((status) => status === "known").length;
  return {
    reviewed,
    known,
    reviewedPercent: Math.round((reviewed / day.words.length) * 100),
    masteryPercent: Math.round((known / day.words.length) * 100),
  };
}

export function VocabApp({ user }: { user: User }) {
  const [progress, setProgress] = useState<ProgressMap>({});
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDayId, setSelectedDayId] = useState<number | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewOnly, setReviewOnly] = useState(false);
  const [completedPass, setCompletedPass] = useState<
    "all" | "review" | null
  >(null);
  const [resetDayId, setResetDayId] = useState<number | null>(null);
  const [savingWordId, setSavingWordId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadProgress() {
      try {
        const response = await fetch("/api/progress", { cache: "no-store" });
        if (!response.ok) throw new Error("load failed");
        const data = (await response.json()) as {
          progress: { wordId: string; status: Status }[];
        };
        if (!cancelled) {
          setProgress(
            Object.fromEntries(
              data.progress.map((item) => [item.wordId, item.status]),
            ),
          );
        }
      } catch {
        if (!cancelled) {
          showToast("진도를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadProgress();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const selectedDay =
    selectedDayId === null ? null : studyDays[selectedDayId - 1];

  const activeWords = useMemo(() => {
    if (!selectedDay) return [];
    if (!reviewOnly) return selectedDay.words;
    return selectedDay.words.filter(
      (word) => progress[word.id] !== "known",
    );
  }, [progress, reviewOnly, selectedDay]);

  const currentWord = activeWords[cardIndex] ?? null;

  useEffect(() => {
    if (cardIndex >= activeWords.length) {
      setCardIndex(Math.max(0, activeWords.length - 1));
    }
  }, [activeWords.length, cardIndex]);

  const openDay = useCallback((dayId: number) => {
    setSelectedDayId(dayId);
    setCardIndex(0);
    setIsFlipped(false);
    setReviewOnly(false);
    setCompletedPass(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const closeStudy = useCallback(() => {
    setSelectedDayId(null);
    setCardIndex(0);
    setIsFlipped(false);
    setReviewOnly(false);
    setCompletedPass(null);
  }, []);

  const goToCard = useCallback(
    (index: number) => {
      if (!activeWords.length) return;
      const next = Math.min(Math.max(index, 0), activeWords.length - 1);
      setCardIndex(next);
      setIsFlipped(false);
      setCompletedPass(null);
    },
    [activeWords.length],
  );

  const saveStatus = useCallback(
    async (status: Status) => {
      if (!selectedDay || !currentWord || savingWordId || completedPass) return;
      const previous = progress[currentWord.id];
      setProgress((current) => ({ ...current, [currentWord.id]: status }));
      setSavingWordId(currentWord.id);

      try {
        const response = await fetch("/api/progress", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            day: selectedDay.id,
            wordId: currentWord.id,
            status,
          }),
        });
        if (!response.ok) throw new Error("save failed");

        if (cardIndex >= activeWords.length - 1) {
          setIsFlipped(false);
          setCompletedPass(reviewOnly ? "review" : "all");
          return;
        }

        const nextIndex =
          reviewOnly && status === "known" ? cardIndex : cardIndex + 1;
        window.setTimeout(() => goToCard(nextIndex), 120);
      } catch {
        setProgress((current) => {
          const next = { ...current };
          if (previous) next[currentWord.id] = previous;
          else delete next[currentWord.id];
          return next;
        });
        showToast("저장하지 못했어요. 인터넷 연결을 확인해 주세요.");
      } finally {
        setSavingWordId(null);
      }
    },
    [
      activeWords.length,
      cardIndex,
      completedPass,
      currentWord,
      goToCard,
      progress,
      reviewOnly,
      savingWordId,
      selectedDay,
      showToast,
    ],
  );

  const speak = useCallback(() => {
    if (!currentWord || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentWord.word);
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  }, [currentWord]);

  useEffect(() => {
    if (!selectedDay || completedPass) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        setIsFlipped((value) => !value);
      } else if (event.key === "ArrowLeft") {
        goToCard(cardIndex - 1);
      } else if (event.key === "ArrowRight") {
        goToCard(cardIndex + 1);
      } else if (event.key === "1") {
        void saveStatus("again");
      } else if (event.key === "2") {
        void saveStatus("hard");
      } else if (event.key === "3") {
        void saveStatus("known");
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cardIndex, completedPass, goToCard, saveStatus, selectedDay]);

  async function resetDay(dayId: number) {
    const day = studyDays[dayId - 1];
    const previous = { ...progress };
    setProgress((current) => {
      const next = { ...current };
      day.words.forEach((word) => delete next[word.id]);
      return next;
    });
    setResetDayId(null);
    setCardIndex(0);
    setIsFlipped(false);
    setCompletedPass(null);

    try {
      const response = await fetch(`/api/progress?day=${dayId}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("reset failed");
      showToast(`Day ${dayId} 학습률을 초기화했어요.`);
    } catch {
      setProgress(previous);
      showToast("초기화하지 못했어요. 다시 시도해 주세요.");
    }
  }

  const totals = useMemo(() => {
    const statuses = Object.values(progress);
    const known = statuses.filter((status) => status === "known").length;
    const startedDays = studyDays.filter(
      (day) => dayStats(day, progress).reviewed > 0,
    ).length;
    const completedDays = studyDays.filter(
      (day) => dayStats(day, progress).known === day.words.length,
    ).length;
    return { known, reviewed: statuses.length, startedDays, completedDays };
  }, [progress]);

  async function logout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.reload();
    } catch {
      setIsLoggingOut(false);
      showToast("로그아웃하지 못했어요. 다시 시도해 주세요.");
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button
          className="brand"
          type="button"
          onClick={closeStudy}
          aria-label="학습 홈으로 이동"
        >
          <span className="brand-mark">S</span>
          <span>
            <strong>SPEAK30</strong>
            <small>ACTIVE VOCABULARY</small>
          </span>
        </button>

        <div className="account">
          <div className="account-copy">
            <strong>{user.displayName}</strong>
            <span>PIN 계정 · 진도 자동 저장</span>
          </div>
          <span className="avatar" aria-hidden="true">
            {initials(user.displayName)}
          </span>
          <button
            className="signout"
            type="button"
            onClick={() => void logout()}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? "종료 중" : "로그아웃"}
          </button>
        </div>
      </header>

      {selectedDay ? (
        <StudyView
          day={selectedDay}
          activeWords={activeWords}
          currentWord={currentWord}
          cardIndex={cardIndex}
          isFlipped={isFlipped}
          progress={progress}
          reviewOnly={reviewOnly}
          completedPass={completedPass}
          savingWordId={savingWordId}
          onBack={closeStudy}
          onFlip={() => setIsFlipped((value) => !value)}
          onSpeak={speak}
          onPrevious={() => goToCard(cardIndex - 1)}
          onNext={() => goToCard(cardIndex + 1)}
          onStatus={saveStatus}
          onReviewOnlyChange={(value) => {
            setReviewOnly(value);
            setCardIndex(0);
            setIsFlipped(false);
            setCompletedPass(null);
          }}
          onRestart={() => {
            setCardIndex(0);
            setIsFlipped(false);
            setCompletedPass(null);
          }}
          onReset={() => setResetDayId(selectedDay.id)}
        />
      ) : (
        <Dashboard
          isLoading={isLoading}
          progress={progress}
          totals={totals}
          onOpenDay={openDay}
          onResetDay={setResetDayId}
        />
      )}

      {resetDayId !== null && (
        <ResetDialog
          dayId={resetDayId}
          onCancel={() => setResetDayId(null)}
          onConfirm={() => void resetDay(resetDayId)}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </main>
  );
}

function Dashboard({
  isLoading,
  progress,
  totals,
  onOpenDay,
  onResetDay,
}: {
  isLoading: boolean;
  progress: ProgressMap;
  totals: {
    known: number;
    reviewed: number;
    startedDays: number;
    completedDays: number;
  };
  onOpenDay: (dayId: number) => void;
  onResetDay: (dayId: number) => void;
}) {
  const overallPercent = Math.round((totals.known / totalWordCount) * 100);

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">30 DAYS · 300 WORDS</span>
          <h1>
            아는 단어를
            <br />
            <em>말하는 단어로.</em>
          </h1>
          <p>
            단어의 뜻만 외우지 않고, 자주 붙는 표현과 회화 예문을 함께
            익혀 실제 대화에서 바로 꺼내 쓰는 훈련입니다.
          </p>
        </div>

        <div className="overall-card">
          <div className="ring" style={{ "--progress": overallPercent } as React.CSSProperties}>
            <span>{overallPercent}%</span>
            <small>전체 숙련도</small>
          </div>
          <div className="overall-stats">
            <div>
              <strong>{totals.known}</strong>
              <span>익힌 단어</span>
            </div>
            <div>
              <strong>{totals.startedDays}</strong>
              <span>시작한 Day</span>
            </div>
            <div>
              <strong>{totals.completedDays}</strong>
              <span>완료한 Day</span>
            </div>
          </div>
          <p>
            {totals.known === 0
              ? "Day 1부터 가볍게 시작해 보세요."
              : totals.known === totalWordCount
                ? "300단어를 모두 익혔어요. 복습 모드로 유지하세요."
                : `${totalWordCount - totals.known}개 단어가 남아 있어요.`}
          </p>
        </div>
      </section>

      <section className="day-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">YOUR COURSE</span>
            <h2>오늘의 Day를 선택하세요</h2>
          </div>
          <div className="legend" aria-label="진도 표시 안내">
            <span><i className="reviewed-dot" /> 학습함</span>
            <span><i className="known-dot" /> 앎</span>
          </div>
        </div>

        <div className="day-grid">
          {studyDays.map((day) => {
            const stats = dayStats(day, progress);
            return (
              <article
                className={`day-card ${stats.masteryPercent === 100 ? "complete" : ""}`}
                key={day.id}
              >
                <button
                  className="day-main"
                  type="button"
                  onClick={() => onOpenDay(day.id)}
                  disabled={isLoading}
                >
                  <div className="day-topline">
                    <span>DAY {String(day.id).padStart(2, "0")}</span>
                    {stats.masteryPercent === 100 && (
                      <strong className="done-badge">완료</strong>
                    )}
                  </div>
                  <h3>{day.title}</h3>
                  <p>{day.focus}</p>
                  <div className="mini-progress">
                    <span style={{ width: `${stats.reviewedPercent}%` }} />
                    <i style={{ width: `${stats.masteryPercent}%` }} />
                  </div>
                  <div className="day-metrics">
                    <span>학습 {stats.reviewed}/10</span>
                    <strong>앎 {stats.known}/10</strong>
                  </div>
                </button>
                {stats.reviewed > 0 && (
                  <button
                    className="day-reset"
                    type="button"
                    onClick={() => onResetDay(day.id)}
                    aria-label={`Day ${day.id} 학습률 초기화`}
                  >
                    초기화
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}

function StudyView({
  day,
  activeWords,
  currentWord,
  cardIndex,
  isFlipped,
  progress,
  reviewOnly,
  completedPass,
  savingWordId,
  onBack,
  onFlip,
  onSpeak,
  onPrevious,
  onNext,
  onStatus,
  onReviewOnlyChange,
  onRestart,
  onReset,
}: {
  day: StudyDay;
  activeWords: StudyDay["words"];
  currentWord: StudyDay["words"][number] | null;
  cardIndex: number;
  isFlipped: boolean;
  progress: ProgressMap;
  reviewOnly: boolean;
  completedPass: "all" | "review" | null;
  savingWordId: string | null;
  onBack: () => void;
  onFlip: () => void;
  onSpeak: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onStatus: (status: Status) => Promise<void>;
  onReviewOnlyChange: (value: boolean) => void;
  onRestart: () => void;
  onReset: () => void;
}) {
  const stats = dayStats(day, progress);

  return (
    <section className="study">
      <div className="study-header">
        <button className="back-button" type="button" onClick={onBack}>
          ← 전체 Day
        </button>
        <div className="study-title">
          <span>DAY {String(day.id).padStart(2, "0")}</span>
          <h1>{day.title}</h1>
          <p>{day.focus}</p>
        </div>
        <button className="reset-button" type="button" onClick={onReset}>
          Day 학습률 초기화
        </button>
      </div>

      <div className="study-progress">
        <div>
          <span style={{ width: `${stats.masteryPercent}%` }} />
        </div>
        <p>
          <strong>{stats.known}</strong>/10 앎 · {stats.reviewed}/10 학습함
        </p>
      </div>

      <div className="study-toolbar">
        <label className="review-toggle">
          <input
            type="checkbox"
            checked={reviewOnly}
            onChange={(event) => onReviewOnlyChange(event.target.checked)}
          />
          <span>아직 모르는 단어만</span>
        </label>
        <span className="keyboard-help">Space 뒤집기 · 1 모름 · 2 헷갈림 · 3 앎</span>
      </div>

      {completedPass ? (
        <div className="review-complete">
          <span>DAY {String(day.id).padStart(2, "0")} COMPLETE</span>
          <h2>
            {completedPass === "review"
              ? "복습 한 바퀴 완료!"
              : "오늘의 10단어 학습 완료!"}
          </h2>
          <p>
            {completedPass === "review"
              ? `남은 연습 단어는 ${day.words.length - stats.known}개예요.`
              : `10개 단어를 모두 확인했어요. 현재 ‘앎’은 ${stats.known}개예요.`}
          </p>
          <div className="completion-actions">
            <button type="button" onClick={onBack}>
              전체 Day 보기
            </button>
            <button
              type="button"
              className="completion-secondary"
              onClick={onRestart}
            >
              {completedPass === "review" ? "한 번 더 복습" : "10단어 다시 보기"}
            </button>
          </div>
        </div>
      ) : currentWord ? (
        <div className="study-stage">
          <div className="card-counter">
            <span>
              {cardIndex + 1} / {activeWords.length}
            </span>
            {progress[currentWord.id] && (
              <strong className={`current-status ${progress[currentWord.id]}`}>
                {statusMeta[progress[currentWord.id]].label}
              </strong>
            )}
          </div>

          <button
            key={currentWord.id}
            className={`flashcard ${isFlipped ? "flipped" : ""}`}
            type="button"
            onClick={onFlip}
            aria-label={
              isFlipped
                ? `${currentWord.word} 카드 앞면 보기`
                : `${currentWord.word}의 뜻 보기`
            }
          >
            <span className="flashcard-inner">
              <span className="flashcard-face flashcard-front">
                <small>{currentWord.partOfSpeech}</small>
                <strong>{currentWord.word}</strong>
                <span>뜻을 떠올린 뒤 카드를 눌러 보세요</span>
              </span>
              <span className="flashcard-face flashcard-back">
                <small>{currentWord.partOfSpeech}</small>
                <strong>{currentWord.meaning}</strong>
                <span className="collocation-label">같이 쓰는 표현</span>
                <b>{currentWord.collocation}</b>
                <span className="example-label">회화 예문</span>
                <q>{currentWord.example}</q>
              </span>
            </span>
          </button>

          <div className="card-actions">
            <button
              type="button"
              className="secondary-action"
              onClick={onSpeak}
            >
              발음 듣기
            </button>
            <button
              type="button"
              className="secondary-action"
              onClick={onFlip}
            >
              {isFlipped ? "단어 보기" : "정답 보기"}
            </button>
          </div>

          <div className="rating-actions" aria-label="단어 학습 상태 선택">
            {(Object.keys(statusMeta) as Status[]).map((status) => (
              <button
                key={status}
                type="button"
                className={`rating ${status}`}
                onClick={() => void onStatus(status)}
                disabled={savingWordId === currentWord.id}
              >
                <kbd>{statusMeta[status].shortLabel}</kbd>
                <strong>{statusMeta[status].label}</strong>
                <span>{statusMeta[status].helper}</span>
              </button>
            ))}
          </div>

          <div className="card-navigation">
            <button
              type="button"
              onClick={onPrevious}
              disabled={cardIndex === 0}
            >
              ← 이전
            </button>
            <div>
              {activeWords.map((word, index) => (
                <i
                  key={word.id}
                  className={`${index === cardIndex ? "active" : ""} ${progress[word.id] ?? ""}`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onNext}
              disabled={cardIndex >= activeWords.length - 1}
            >
              다음 →
            </button>
          </div>
        </div>
      ) : (
        <div className="review-complete">
          <span>DAY {String(day.id).padStart(2, "0")}</span>
          <h2>복습할 단어가 없어요!</h2>
          <p>10개 단어를 모두 ‘앎’으로 평가했습니다.</p>
          <button type="button" onClick={() => onReviewOnlyChange(false)}>
            전체 단어 다시 보기
          </button>
        </div>
      )}
    </section>
  );
}

function ResetDialog({
  dayId,
  onCancel,
  onConfirm,
}: {
  dayId: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onCancel}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reset-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span>DAY {String(dayId).padStart(2, "0")}</span>
        <h2 id="reset-title">학습률을 초기화할까요?</h2>
        <p>
          이 Day의 `모름`, `헷갈림`, `앎` 기록이 모두 지워집니다. 다른
          Day의 진도에는 영향을 주지 않습니다.
        </p>
        <div>
          <button type="button" onClick={onCancel}>
            취소
          </button>
          <button type="button" className="danger" onClick={onConfirm}>
            초기화
          </button>
        </div>
      </div>
    </div>
  );
}
