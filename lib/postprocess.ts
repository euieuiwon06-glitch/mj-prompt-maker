import type { ModelOutput } from "./schema";
import type { Aspect, GenerateResult, Mode, PromptItem } from "./types";

export const DEFAULT_NO = ["text", "letters", "numbers", "typography", "logo"];
export const PERSON_NO = ["person", "face", "human"];
export const TEXT_TERMS = ["text", "letters"];
const BANNED = ["photo", "photos", "collage", "editorial", "portrait", "portraits"];
export const MAX_BODY_WORDS = 60;

const STOP = new Set(["a", "an", "the", "and", "or", "of", "with", "in", "on", "at", "to", "for", "by", "from", "into", "very", "is", "as", "its", "like", "feel", "feeling", "style", "look"]);
const stem = (w: string) => w.toLowerCase().replace(/ies$/, "y").replace(/(?<!s)s$/, "");
const tokens = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stem);

/** want 문구의 핵심 단어가 60% 이상 본문에 있으면 반영된 것으로 본다 */
export function isCovered(body: string, wantEn: string): boolean {
  const have = new Set(tokens(body));
  const need = tokens(wantEn).filter((w) => w.length > 2 && !STOP.has(w));
  if (need.length === 0) return true;
  const hit = need.filter((w) => have.has(w)).length;
  return hit / need.length >= 0.6;
}

/** "no people" 같은 피하고 싶은 것 → --no 항목 */
export function avoidTerms(wants: { en: string }[]): string[] {
  return wants
    .map((w) => w.en.trim())
    .filter((e) => /^(no|without|avoid)\s+/i.test(e))
    .map((e) => e.replace(/^(no|without|avoid)\s+/i, "").trim().toLowerCase())
    .filter(Boolean);
}

const PLACEHOLDER_RE = /\[[^\]]*\]|\{[^}]*\}|<[^>]*>/;

interface Param {
  key: string;
  value: string;
}

/** "body --ar 3:4 --no a, b" → { body, params } */
export function parsePrompt(prompt: string): { body: string; params: Param[] } {
  const flat = prompt.replace(/\s+/g, " ").trim();
  // "off-white" 같은 하이픈은 건드리지 않고, 공백 뒤 "--영문"만 파라미터로 본다
  const parts = flat.split(/(?:^|\s)--(?=[a-zA-Z])/);
  const body = parts[0].trim().replace(/[\s,.;]+$/, "");
  const params = parts.slice(1).map((s) => {
    const t = s.trim();
    const i = t.indexOf(" ");
    return i < 0
      ? { key: t.toLowerCase(), value: "" }
      : { key: t.slice(0, i).toLowerCase(), value: t.slice(i + 1).trim().replace(/[\s,]+$/, "") };
  });
  return { body, params };
}

export function wordCount(body: string): number {
  return body.split(/[\s,]+/).filter(Boolean).length;
}

const norm = (s: string) => s.toLowerCase().trim();
const uniq = (xs: string[]) => {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = norm(x);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function containsWord(haystack: string, word: string) {
  return new RegExp(`\\b${escapeRe(word)}\\b`, "i").test(haystack);
}

/** 레퍼런스 오브젝트 중 대상과 다른 것들 (예: "grapes") */
export function foreignObjects(out: ModelOutput): string[] {
  // 대상 + 사용자가 원한 것(피하고 싶은 것 제외)에 들어 있는 단어는 오브젝트로 막지 않는다
  const subj = norm([out.subject.en, ...out.wants.filter((w) => !/^(no|without|avoid)\s/i.test(w.en.trim())).map((w) => w.en)].join(" "));
  const objs: string[] = [];
  for (const a of out.analyses) {
    if (!a.flags.hasObject) continue;
    for (const raw of a.flags.hasObject.split(/[,/]| and /)) {
      const o = norm(raw);
      if (!o) continue;
      // 대상 문구에 이미 들어 있는 단어(예: 대상 "glass perfume bottle"의 "bottle")는 제외
      const words = o.split(/\s+/);
      if (words.some((w) => w.length > 2 && containsWord(subj, w))) continue;
      objs.push(o);
    }
  }
  return uniq(objs);
}

export interface Issue {
  hard: boolean;
  message: string; // 모델 재시도용 영어
  ko: string; // 화면 표시용
}

export interface CheckOutcome {
  result: GenerateResult;
  hardIssues: Issue[];
}

/**
 * 모델 출력을 규칙에 맞게 고친다.
 * - --ar 를 사용자 선택값으로 교체, --v 제거
 * - --no 에 기본값·인물·레퍼런스 오브젝트 보강 (글자 대상이면 text, letters 제외)
 * - 플레이스홀더 / 금지어 / 레퍼런스 오브젝트가 본문에 들어간 경우 = hard issue (재생성 대상)
 * - 내 요청(wants)이 프롬프트에 빠짐 = hard issue
 * - 60단어 초과 = 경고만
 */
export function postprocess(
  out: ModelOutput,
  opts: { aspectRatio: Aspect; mode: Mode; imageIds: string[]; attempts: number },
): CheckOutcome {
  const fixes: string[] = [];
  const hardIssues: Issue[] = [];
  const ids = new Set(opts.imageIds);

  const anyPerson = out.analyses.some((a) => a.flags.hasPerson);
  const objects = foreignObjects(out);
  const required: string[] = [
    ...(out.subject.isTextBased ? DEFAULT_NO.filter((t) => !TEXT_TERMS.includes(t)) : DEFAULT_NO),
    ...(anyPerson && !out.subject.isPerson ? PERSON_NO : []),
    ...objects,
    ...avoidTerms(out.wants),
  ];
  const positiveWants = out.wants.filter((w) => !/^(no|without|avoid)\s/i.test(w.en.trim()));

  const prompts: PromptItem[] = out.prompts.map((p, idx) => {
    const warnings: string[] = [];
    const tag = `프롬프트 ${idx + 1}`;
    const { body, params } = parsePrompt(p.prompt);

    // 플레이스홀더
    if (PLACEHOLDER_RE.test(p.prompt) || /\bsubject\b/i.test(body)) {
      hardIssues.push({
        hard: true,
        message: `prompt ${idx + 1} contains a placeholder; write the real English subject "${out.subject.en}"`,
        ko: `${tag}: 플레이스홀더가 남음`,
      });
    }

    // 금지어
    if (!out.subject.isPhotographic) {
      const found = BANNED.filter((w) => containsWord(body, w));
      if (found.length) {
        hardIssues.push({
          hard: true,
          message: `prompt ${idx + 1} uses banned words (${found.join(", ")}); remove them`,
          ko: `${tag}: 금지어 사용 (${found.join(", ")})`,
        });
        warnings.push(`금지어 포함: ${found.join(", ")}`);
      }
    }

    // 레퍼런스 오브젝트가 본문(대상 자리)에 들어간 경우
    const leaked = objects.filter((o) => containsWord(body, o));
    if (leaked.length) {
      hardIssues.push({
        hard: true,
        message: `prompt ${idx + 1} uses reference objects (${leaked.join(", ")}) in the body; the subject must only be "${out.subject.en}", put those objects in --no`,
        ko: `${tag}: 레퍼런스 오브젝트가 본문에 들어감 (${leaked.join(", ")})`,
      });
      warnings.push(`레퍼런스 오브젝트가 본문에 있음: ${leaked.join(", ")}`);
    }

    // 내 요청 반영 여부
    const coverage = out.wants.map((w) => ({
      ko: w.ko,
      ok: positiveWants.includes(w) ? isCovered(body, w.en) : true, // 피하고 싶은 것은 --no로 들어감
    }));
    const missing = positiveWants.filter((w) => !isCovered(body, w.en));
    if (missing.length) {
      hardIssues.push({
        hard: true,
        message: `prompt ${idx + 1} drops the user's wants: ${missing.map((w) => `"${w.en}"`).join(", ")}; include each of them, cut weaker reference details instead`,
        ko: `${tag}: 요청이 빠짐 (${missing.map((w) => w.ko).join(", ")})`,
      });
      warnings.push(`요청 빠짐: ${missing.map((w) => w.ko).join(", ")}`);
    }

    // 길이
    const wc = wordCount(body);
    if (wc > MAX_BODY_WORDS) warnings.push(`본문 ${wc}단어 (${MAX_BODY_WORDS}단어 초과)`);

    // 파라미터 정리
    const rest: Param[] = [];
    let modelNo: string[] = [];
    let hadNo = false;
    for (const prm of params) {
      if (prm.key === "ar" || prm.key === "aspect") {
        if (prm.value !== opts.aspectRatio) fixes.push(`${tag}: --ar ${prm.value || "(빈 값)"} → ${opts.aspectRatio}`);
        continue;
      }
      if (prm.key === "v" || prm.key === "version") {
        fixes.push(`${tag}: --v 제거`);
        continue;
      }
      if (prm.key === "no") {
        hadNo = true;
        modelNo = modelNo.concat(prm.value.split(",").map((s) => s.trim()).filter(Boolean));
        continue;
      }
      if (["sref", "sw", "style", "stylize", "s"].includes(prm.key)) {
        fixes.push(`${tag}: --${prm.key} 제거 (sref는 따로 추천)`);
        continue;
      }
      rest.push(prm);
    }
    if (!params.some((x) => x.key === "ar" || x.key === "aspect")) fixes.push(`${tag}: --ar ${opts.aspectRatio} 추가`);
    if (!hadNo) fixes.push(`${tag}: --no 기본값 추가`);

    if (out.subject.isTextBased) {
      const before = modelNo.length;
      modelNo = modelNo.filter((t) => !TEXT_TERMS.includes(norm(t)));
      if (modelNo.length !== before) fixes.push(`${tag}: 글자 대상이라 --no에서 text, letters 제외`);
    }
    const added = required.filter((r) => !modelNo.some((m) => norm(m) === norm(r)));
    if (hadNo && added.length) fixes.push(`${tag}: --no에 ${added.join(", ")} 추가`);
    const noList = uniq([...modelNo, ...required]);

    const final = [
      body,
      `--ar ${opts.aspectRatio}`,
      ...rest.map((r) => (r.value ? `--${r.key} ${r.value}` : `--${r.key}`)),
      `--no ${noList.join(", ")}`,
    ].join(" ");

    return {
      label: p.label,
      imageId: p.imageId && ids.has(p.imageId) ? p.imageId : null,
      prompt: final,
      note: p.note,
      warnings,
      coverage,
    };
  });

  // 개별 모드: 이미지마다 1개
  if (opts.mode === "individual") {
    const covered = new Set(prompts.map((p) => p.imageId));
    const missing = opts.imageIds.filter((id) => !covered.has(id));
    if (missing.length) {
      hardIssues.push({
        hard: true,
        message: `individual mode needs exactly one prompt per image; missing ${missing.join(", ")}`,
        ko: `개별 모드인데 ${missing.join(", ")} 프롬프트가 없음`,
      });
    }
  }

  // sref 정리
  const drop = out.sref.drop.filter((d) => ids.has(d.imageId));
  // 대상이 사람이 아니면 인물 레퍼런스는 항상 뺀다
  if (!out.subject.isPerson) {
    for (const a of out.analyses) {
      if (a.flags.hasPerson && ids.has(a.imageId) && !drop.some((d) => d.imageId === a.imageId)) {
        drop.push({ imageId: a.imageId, reason: "인물이 들어 있어 얼굴·사람 형태를 끌고 옴" });
        fixes.push(`sref: 인물 이미지 ${a.imageId}를 뺄 목록으로 옮김`);
      }
    }
  }
  const dropIds = new Set(drop.map((d) => d.imageId));
  let keep = uniq(out.sref.keep.filter((id) => ids.has(id) && !dropIds.has(id)));
  if (keep.length > 3) {
    fixes.push(`sref 추천을 3장으로 줄임`);
    keep = keep.slice(0, 3);
  }
  const sw = Math.max(0, Math.min(1000, Math.round(out.sref.sw)));

  const result: GenerateResult = {
    subject: out.subject,
    wants: out.wants,
    intent: out.intent,
    analyses: out.analyses
      .filter((a) => ids.has(a.imageId))
      .map((a) => ({
        ...a,
        // 재현 키워드에서도 레퍼런스 오브젝트·사람은 뺀다 (대상 자리로 끌려오지 않게)
        keywords: a.keywords.filter(
          (k) => !objects.some((o) => containsWord(k, o)) && (out.subject.isPerson || !/\b(person|people|man|woman|face|girl|boy|human)\b/i.test(k)),
        ),
        palette: a.palette.filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex.trim())).map((c) => ({ ...c, hex: c.hex.trim().toUpperCase() })),
      })),
    roles: opts.mode === "combined" ? out.roles.map((r) => ({ ...r, from: r.from.filter((f) => ids.has(f)) })) : [],
    prompts,
    sref: { keep, drop, sw },
    fixes: uniq(fixes),
    attempts: opts.attempts,
  };
  return { result, hardIssues };
}

/** 모델 텍스트에서 JSON 꺼내기 (코드펜스·앞뒤 잡음 허용) */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const s = t.indexOf("{");
    const e = t.lastIndexOf("}");
    if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1));
    throw new Error("JSON을 찾지 못함");
  }
}
