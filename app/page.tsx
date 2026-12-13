"use client";

import { useEffect, useState } from "react";
import { ImageDrop } from "@/components/ImageDrop";
import { ResultView } from "@/components/ResultView";
import { Segmented } from "@/components/Segmented";
import { loadHistory, saveHistory, type RunRecord } from "@/lib/history";
import { prepareImage, type PreparedImage } from "@/lib/resize";
import { ASPECTS, MAX_IMAGES, type Aspect, type GenerateRequest, type GenerateResult, type Mode, type Tone } from "@/lib/types";

export default function Home() {
  const [images, setImages] = useState<PreparedImage[]>([]);
  const [resizing, setResizing] = useState(false);
  const [subject, setSubject] = useState("");
  const [mode, setMode] = useState<Mode>("combined");
  const [aspect, setAspect] = useState<Aspect>("3:4");
  const [tone, setTone] = useState<Tone>("auto");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<RunRecord[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  const current = history.find((h) => h.id === currentId) ?? null;
  const canGenerate = images.length > 0 && subject.trim().length > 0 && !loading && !resizing;
  const blockReason = loading
    ? null
    : resizing
      ? "이미지를 줄이는 중이에요."
      : images.length === 0
        ? "레퍼런스 이미지를 1장 이상 올려주세요."
        : !subject.trim()
          ? "만들고 싶은 것을 적어야 생성할 수 있어요."
          : null;

  const addFiles = async (files: File[]) => {
    const room = MAX_IMAGES - images.length;
    const picked = files.slice(0, room);
    if (files.length > room) setError(`이미지는 최대 ${MAX_IMAGES}장까지예요. ${files.length - room}장은 빼고 올렸어요.`);
    else setError(null);
    setResizing(true);
    try {
      const prepared: PreparedImage[] = [];
      for (const f of picked) {
        try {
          prepared.push(await prepareImage(f));
        } catch (e) {
          setError(e instanceof Error ? e.message : "이미지를 읽지 못했어요.");
        }
      }
      setImages((prev) => [...prev, ...prepared].slice(0, MAX_IMAGES));
    } finally {
      setResizing(false);
    }
  };

  const generate = async () => {
    if (!canGenerate) return;
    setLoading(true);
    setError(null);
    const withIds = images.map((img, i) => ({ ...img, id: `img${i + 1}` }));
    // 배포 서버 요청 한도(4.5MB) 대비: 합계가 크면 작은 버전으로 보냄
    const total = withIds.reduce((n, i) => n + i.base64.length, 0);
    const useSmall = total > 3_600_000;
    const body: GenerateRequest = {
      images: withIds.map((i) => ({ id: i.id, mediaType: i.mediaType, base64: useSmall ? i.base64Small : i.base64 })),
      brief: subject.trim(),
      mode,
      aspectRatio: aspect,
      tone,
    };
    try {
      const send = () =>
        fetch(`${process.env.NEXT_PUBLIC_API_BASE ?? ""}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-app-password": readPassword() },
          body: JSON.stringify(body),
        });
      let res = await send();
      if (res.status === 401) {
        const data = (await res.json().catch(() => ({}))) as { needPassword?: boolean };
        if (data.needPassword) {
          const pw = window.prompt("비밀번호를 입력하세요");
          if (!pw) throw new Error("비밀번호가 있어야 생성할 수 있어요.");
          writePassword(pw);
          res = await send();
        }
      }
      const data = (await res.json().catch(() => ({}))) as GenerateResult & { error?: string; needPassword?: boolean };
      if (data.needPassword) writePassword("");
      if (!res.ok || data.error) throw new Error(data.error ?? `오류 (${res.status})`);
      const rec: RunRecord = {
        id: `${Date.now()}`,
        createdAt: Date.now(),
        subject: body.brief,
        mode,
        aspectRatio: aspect,
        tone,
        thumbs: Object.fromEntries(withIds.map((i) => [i.id, i.thumb])),
        names: Object.fromEntries(withIds.map((i) => [i.id, i.name])),
        result: data,
      };
      setHistory((prev) => saveHistory([rec, ...prev]));
      setCurrentId(rec.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "생성에 실패했어요.");
    } finally {
      setLoading(false);
    }
  };

  const openRecord = (rec: RunRecord) => {
    setCurrentId(rec.id);
    setSubject(rec.subject);
    setMode(rec.mode);
    setAspect(rec.aspectRatio);
    setTone(rec.tone);
  };

  const removeRecord = (id: string) => {
    setHistory((prev) => saveHistory(prev.filter((h) => h.id !== id)));
    if (currentId === id) setCurrentId(null);
  };

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1280px] items-baseline justify-between gap-4 px-4 py-4 sm:px-6">
          <h1 className="text-[15px] font-semibold tracking-tight">레퍼런스 → 미드저니 프롬프트</h1>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1280px] gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-10">
        {/* 입력 */}
        <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <section>
            <h2 className="mb-2 text-sm font-semibold">
              레퍼런스 이미지 <span className="font-normal text-muted">{images.length}/{MAX_IMAGES}</span>
            </h2>
            <ImageDrop
              images={images}
              busy={resizing}
              onAdd={addFiles}
              onRemove={(key) => setImages((prev) => prev.filter((i) => i.key !== key))}
            />
          </section>

          <section>
            <label htmlFor="subject" className="mb-2 block text-sm font-semibold">
              만들고 싶은 것 <span className="font-normal text-accent">필수</span>
            </label>
            <textarea
              id="subject"
              rows={5}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate();
              }}
              placeholder={"예: 지하철 노선도를 활용한 선적 그래픽 포스터.\n노선이 화면을 꽉 채우고 차갑고 정돈된 느낌.\n형광 초록 포인트 하나, 사람은 없이."}
              className="w-full resize-y border border-line bg-field px-3 py-2.5 text-[15px] leading-snug outline-none placeholder:text-muted/70 focus:border-ink"
            />
            <p className="mt-1.5 text-xs text-muted">
              대상, 분위기, 구도, 색, 쓰임새, 빼고 싶은 것까지 자유롭게 적어주세요. 적은 내용은 프롬프트에 빠짐없이 들어가는지 검사해요.
            </p>
          </section>

          <Segmented<Mode>
            label="모드"
            value={mode}
            onChange={setMode}
            options={[
              { value: "combined", label: "종합" },
              { value: "individual", label: "개별" },
            ]}
            hint={mode === "combined" ? "모든 레퍼런스를 섞어서 프롬프트 1개 + 변형" : "이미지마다 프롬프트 1개씩"}
          />

          <Segmented<Aspect> label="비율" value={aspect} onChange={setAspect} options={ASPECTS.map((a) => ({ value: a, label: a }))} />

          <Segmented<Tone>
            label="배경 톤"
            value={tone}
            onChange={setTone}
            options={[
              { value: "auto", label: "자동" },
              { value: "light", label: "밝은 배경" },
              { value: "dark", label: "어두운 배경" },
            ]}
          />

          <div>
            <button
              type="button"
              onClick={generate}
              disabled={!canGenerate}
              className="min-h-12 w-full bg-accent text-[15px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-ink/15 disabled:text-ink/45"
            >
              {loading ? "분석하고 쓰는 중…" : "생성"}
            </button>
            {blockReason && <p className="mt-2 text-xs text-muted">{blockReason}</p>}
            {error && (
              <p role="alert" className="mt-2 bg-warn-soft px-3 py-2 text-sm text-warn">
                {error}
              </p>
            )}
          </div>

          {history.length > 0 && (
            <section className="border-t border-line pt-5">
              <h2 className="mb-2 text-sm font-semibold">
                히스토리 <span className="font-normal text-muted">최근 {history.length}개</span>
              </h2>
              <ul className="max-h-72 space-y-1 overflow-y-auto p-px">
                {history.map((h) => (
                  <li key={h.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openRecord(h)}
                      className={[
                        "flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm",
                        h.id === currentId ? "bg-surface ring-1 ring-ink" : "hover:ring-1 hover:ring-line",
                      ].join(" ")}
                    >
                      <span className="flex shrink-0 -space-x-2">
                        {Object.values(h.thumbs)
                          .slice(0, 3)
                          .map((t, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={i} src={t} alt="" className="h-6 w-6 border border-surface object-cover" />
                          ))}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{h.subject}</span>
                      <span className="shrink-0 text-[11px] text-muted">
                        {h.mode === "combined" ? "종합" : "개별"} · {new Date(h.createdAt).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecord(h.id)}
                      aria-label={`${h.subject} 기록 삭제`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center text-muted opacity-0 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden>
                        <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* 결과 */}
        <div className="min-w-0">
          {loading && !current && <LoadingState />}
          {current ? (
            <ResultView rec={current} onRegenerate={generate} loading={loading} />
          ) : (
            !loading && <EmptyState />
          )}
        </div>
      </main>
    </div>
  );
}

const PW_KEY = "mj-prompt-maker:password";
function readPassword(): string {
  try {
    return localStorage.getItem(PW_KEY) ?? "";
  } catch {
    return "";
  }
}
function writePassword(pw: string) {
  try {
    if (pw) localStorage.setItem(PW_KEY, pw);
    else localStorage.removeItem(PW_KEY);
  } catch {
    /* 저장소를 못 쓰는 환경 */
  }
}

function EmptyState() {
  return (
    <div className="flex min-h-[240px] flex-col justify-center border border-dashed lg:min-h-[420px] border-line px-6 py-10">
      <p className="text-lg font-semibold">결과가 여기에 나와요</p>
      <ol className="mt-4 space-y-2 text-sm text-muted">
        <li>1. 레퍼런스 이미지를 올리고</li>
        <li>2. 만들고 싶은 것을 적은 다음</li>
        <li>3. 생성을 누르면 이미지별 분석, 프롬프트, sref 추천이 나와요.</li>
      </ol>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex min-h-[420px] items-center justify-center border border-line bg-surface">
      <p className="text-sm text-muted">레퍼런스를 분석하고 프롬프트를 쓰는 중… (보통 20~60초)</p>
    </div>
  );
}
