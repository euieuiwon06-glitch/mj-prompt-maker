"use client";

import type { RunRecord } from "@/lib/history";
import { CopyButton } from "./CopyButton";

function Thumb({ rec, id, size = "md" }: { rec: RunRecord; id: string; size?: "sm" | "md" }) {
  const n = id.replace(/^img/, "");
  const src = rec.thumbs[id];
  const box = size === "sm" ? "h-7 w-7" : "h-16 w-16";
  return (
    <span className={`relative inline-block shrink-0 overflow-hidden border border-line bg-paper ${box}`} title={rec.names[id] ?? id}>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      )}
      <span className="absolute left-0.5 top-0.5 bg-ink/80 px-1 font-mono text-[9px] leading-tight text-white">{n}</span>
    </span>
  );
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Badge({ children, tone = "warn" }: { children: React.ReactNode; tone?: "warn" | "plain" }) {
  return (
    <span
      className={[
        "inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium",
        tone === "warn" ? "bg-warn-soft text-warn" : "border border-line text-muted",
      ].join(" ")}
    >
      {children}
    </span>
  );
}

export function ResultView({ rec, onRegenerate, loading }: { rec: RunRecord; onRegenerate: () => void; loading: boolean }) {
  const r = rec.result;
  const main = r.prompts[0];
  const variants = rec.mode === "combined" ? r.prompts.slice(1) : [];
  const individual = rec.mode === "individual";

  return (
    <div className="space-y-6">
      {/* 의도 */}
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>{individual ? "개별" : "종합"}</span>
          <span aria-hidden>·</span>
          <span className="font-mono">--ar {rec.aspectRatio}</span>
          <span aria-hidden>·</span>
          <span>주제 <span className="font-mono text-ink">{r.subject.en}</span></span>
        </div>
        <p className="text-xl font-semibold leading-snug text-pretty">{r.intent}</p>
        {r.wants && r.wants.length > 0 && (
          <div className="pt-1">
            <p className="mb-1.5 text-xs font-medium text-muted">내 요청 → 프롬프트 문구</p>
            <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {r.wants.map((w, i) => (
                <li key={i} className="flex min-w-0 gap-2">
                  <span className="shrink-0">{w.ko}</span>
                  <span aria-hidden className="text-muted">→</span>
                  <span className="min-w-0 font-mono text-[12.5px] text-muted">{w.en}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onRegenerate}
            disabled={loading}
            className="min-h-9 border border-ink px-3 text-sm font-medium hover:bg-ink hover:text-white disabled:cursor-wait disabled:opacity-50"
          >
            {loading ? "다시 만드는 중…" : "전체 다시 생성"}
          </button>
        </div>
      </header>

      {/* 최종 프롬프트 */}
      {!individual && main && (
        <Section title="최종 프롬프트">
          <PromptBlock text={main.prompt} note={main.note} warnings={main.warnings} coverage={main.coverage} emphasis />
        </Section>
      )}

      {individual && (
        <Section title="이미지별 프롬프트">
          <div className="space-y-4">
            {r.prompts.map((p, i) => (
              <div key={i} className="flex gap-3">
                {p.imageId && <Thumb rec={rec} id={p.imageId} />}
                <div className="min-w-0 flex-1">
                  <p className="mb-1.5 text-sm font-medium">{p.label}</p>
                  <PromptBlock text={p.prompt} note={p.note} warnings={p.warnings} coverage={p.coverage} />
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* 변형 */}
      {variants.length > 0 && (
        <Section title="변형">
          <div className="space-y-4">
            {variants.map((p, i) => (
              <div key={i}>
                <p className="mb-1.5 text-sm font-medium">{p.label}</p>
                <PromptBlock text={p.prompt} note={p.note} warnings={p.warnings} coverage={p.coverage} />
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* sref */}
      <Section title="sref 추천" aside={<span className="font-mono text-sm">--sw {r.sref.sw}</span>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-muted">남길 이미지 ({r.sref.keep.length}/3)</p>
            {r.sref.keep.length ? (
              <div className="flex flex-wrap gap-2">
                {r.sref.keep.map((id) => (
                  <Thumb key={id} rec={rec} id={id} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">sref 없이 프롬프트만 쓰는 걸 권해요.</p>
            )}
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-muted">뺄 이미지</p>
            {r.sref.drop.length ? (
              <ul className="space-y-2">
                {r.sref.drop.map((d) => (
                  <li key={d.imageId} className="flex items-center gap-2 text-sm">
                    <Thumb rec={rec} id={d.imageId} size="sm" />
                    <span>{d.reason}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">없음</p>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          {r.sref.sw <= 100 ? "형태는 프롬프트로 잡고 질감만 가져오는 값" : r.sref.sw >= 150 ? "스타일을 강하게 따라가는 값" : "중간 정도로 따라가는 값"}
        </p>
      </Section>

      {/* 역할 분배 */}
      {!individual && r.roles.length > 0 && (
        <Section title="역할 분배">
          <ul className="divide-y divide-line border border-line bg-surface">
            {r.roles.map((role, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm">
                <span className="w-28 shrink-0 font-medium">{role.role}</span>
                <span className="flex items-center gap-1" aria-label="가져온 이미지">
                  <span aria-hidden className="text-muted">←</span>
                  {role.from.map((id) => (
                    <Thumb key={id} rec={rec} id={id} size="sm" />
                  ))}
                </span>
                <span className="min-w-0 flex-1 text-muted">{role.takes}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 이미지별 분석 */}
      <Section title="이미지별 분석">
        <ul className="space-y-3">
          {r.analyses.map((a) => (
            <li key={a.imageId} className="border border-line bg-surface p-3 sm:p-4">
              <div className="flex gap-3">
                <Thumb rec={rec} id={a.imageId} />
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  <Row k="그래픽" v={a.graphic} />
                  <Row k="형상" v={a.shape} />
                  <Row k="스타일" v={a.style} />
                  {(a.flags.hasPerson || a.flags.hasText || a.flags.hasObject) && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {a.flags.hasPerson && <Badge>인물 포함</Badge>}
                      {a.flags.hasText && <Badge>글자 포함</Badge>}
                      {a.flags.hasObject && <Badge>구체적 오브젝트 포함 · {a.flags.hasObject}</Badge>}
                    </div>
                  )}
                </div>
              </div>

              {a.palette && a.palette.length > 0 && (
                <div className="mt-3">
                  <div className="flex h-6 overflow-hidden border border-line" aria-hidden>
                    {a.palette.map((c) => (
                      <span key={c.hex} style={{ background: c.hex, flexGrow: Math.max(c.share, 3) }} title={`${c.name} ${c.hex} · ${c.share}%`} />
                    ))}
                  </div>
                  <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {a.palette.map((c) => (
                      <li key={c.hex} className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 border border-line" style={{ background: c.hex }} aria-hidden />
                        <span>{c.name}</span>
                        <span className="font-mono text-muted">{c.hex}</span>
                        <span className="text-muted">{c.share}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(a.medium || a.texture || a.composition || a.light) && (
                <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                  {a.medium && <Row k="매체" v={a.medium} />}
                  {a.texture && <Row k="질감" v={a.texture} />}
                  {a.composition && <Row k="구도" v={a.composition} />}
                  {a.light && <Row k="빛" v={a.light} />}
                </div>
              )}

              {a.keywords && a.keywords.length > 0 && (
                <div className="mt-3 flex items-start gap-2 border-t border-line pt-3">
                  <ul className="flex min-w-0 flex-1 flex-wrap gap-1" aria-label="재현 키워드">
                    {a.keywords.map((k) => (
                      <li key={k} className="border border-line px-1.5 py-0.5 font-mono text-[11.5px]">
                        {k}
                      </li>
                    ))}
                  </ul>
                  <CopyButton text={a.keywords.join(", ")} label="키워드 복사" />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Section>

      {r.fixes.length > 0 && (
        <details className="border-t border-line pt-4 text-xs text-muted">
          <summary className="cursor-pointer select-none">서버에서 자동으로 고친 내용 {r.fixes.length}건{r.attempts > 1 ? ` · ${r.attempts}번째 시도에서 통과` : ""}</summary>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {r.fixes.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <p className="flex gap-2">
      <span className="w-11 shrink-0 text-muted">{k}</span>
      <span className="min-w-0">{v}</span>
    </p>
  );
}

function PromptBlock({
  text,
  note,
  warnings,
  coverage,
  emphasis,
}: {
  text: string;
  note: string;
  warnings: string[];
  coverage?: { ko: string; ok: boolean }[];
  emphasis?: boolean;
}) {
  const shownWarnings = warnings.filter((w) => !w.startsWith("요청 빠짐"));
  return (
    <div>
      <div className={["border bg-surface", emphasis ? "border-ink" : "border-line"].join(" ")}>
        <div className="flex items-start gap-3 p-3">
          <pre className={["min-w-0 flex-1 whitespace-pre-wrap break-words font-mono leading-relaxed", emphasis ? "text-[13.5px]" : "text-[12.5px]"].join(" ")}>
            <code>{text}</code>
          </pre>
          <CopyButton text={text} />
        </div>
      </div>
      {coverage && coverage.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1 text-[11px]" aria-label="내 요청 반영">
          {coverage.map((c, i) => (
            <li
              key={i}
              className={["border px-1.5 py-0.5", c.ok ? "border-line text-ink" : "border-warn bg-warn-soft text-warn"].join(" ")}
            >
              {c.ok ? "✓" : "빠짐"} {c.ko}
            </li>
          ))}
        </ul>
      )}
      {(note || shownWarnings.length > 0) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          {note && <span>{note}</span>}
          {shownWarnings.map((w) => (
            <Badge key={w}>{w}</Badge>
          ))}
        </div>
      )}
    </div>
  );
}
