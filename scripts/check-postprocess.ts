/**
 * 서버 후처리 규칙 검사 (API 호출 없음): npm run check
 * 기획서 8번 테스트 케이스를 모델 출력 예시로 재현해서 후처리가 규칙대로 고치는지 본다.
 */
import { parsePrompt, postprocess, wordCount } from "../lib/postprocess";
import type { ModelOutput } from "../lib/schema";

const D = { palette: [{ hex: "#7a2bff", name: "보라", share: 60 }, { hex: "bad", name: "x", share: 40 }], medium: "", texture: "", composition: "", light: "", keywords: ["glitch slicing", "glitched grapes", "woman silhouette", "halftone dots"] };
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
  if (!ok) failed++;
}
const noOf = (p: string) =>
  (parsePrompt(p).params.find((x) => x.key === "no")?.value ?? "").split(",").map((s) => s.trim());

const base = (over: Partial<ModelOutput>): ModelOutput => ({
  subject: { en: "subway map line graphic", isPerson: false, isTextBased: false, isPhotographic: false },
  wants: [],
  intent: "",
  analyses: [],
  roles: [],
  prompts: [],
  sref: { keep: [], drop: [], sw: 80 },
  ...over,
});

// 1) 포도 글리치 + 지하철 노선도 → grapes는 --no로, --ar 교체, --v 제거
{
  const out = base({
    analyses: [{ imageId: "img1", graphic: "", shape: "", style: "", ...D, flags: { hasPerson: false, hasText: false, hasObject: "grapes" } }],
    prompts: [{ label: "기본", imageId: null, prompt: "subway map line graphic, glitch slicing, violet, clean off-white background --ar 1:1 --v 7 --no text, letters", note: "" }],
  });
  const { result, hardIssues } = postprocess(out, { aspectRatio: "3:4", mode: "combined", imageIds: ["img1"], attempts: 1 });
  const p = result.prompts[0].prompt;
  check("1. grapes가 --no에 들어감", noOf(p).includes("grapes"), p);
  check("1. 기본 --no 5종 포함", ["text", "letters", "numbers", "typography", "logo"].every((t) => noOf(p).includes(t)));
  check("1. --ar 3:4로 교체", p.includes("--ar 3:4") && !p.includes("--ar 1:1"));
  check("1. --v 제거", !/--v\b/.test(p));
  check("1. 위반 없음", hardIssues.length === 0);
}

// 1-b) 모델이 grapes를 대상으로 써버린 경우 → hard issue (재생성)
{
  const out = base({
    analyses: [{ imageId: "img1", graphic: "", shape: "", style: "", ...D, flags: { hasPerson: false, hasText: false, hasObject: "grapes" } }],
    prompts: [{ label: "기본", imageId: null, prompt: "glitched grapes, violet, off-white background --ar 3:4", note: "" }],
  });
  const { hardIssues } = postprocess(out, { aspectRatio: "3:4", mode: "combined", imageIds: ["img1"], attempts: 1 });
  check("1-b. 본문에 grapes → 재생성 대상", hardIssues.some((i) => i.ko.includes("grapes")));
}

// 2) 인물 레퍼런스 + 유리 향수병 → person, face, human 추가, --no 없으면 붙임
{
  const out = base({
    subject: { en: "glass perfume bottle", isPerson: false, isTextBased: false, isPhotographic: false },
    analyses: [
      { imageId: "img1", graphic: "", shape: "", style: "", ...D, flags: { hasPerson: true, hasText: false, hasObject: "woman" } },
      { imageId: "img2", graphic: "", shape: "", style: "", ...D, flags: { hasPerson: false, hasText: false, hasObject: "glass bottle" } },
    ],
    prompts: [{ label: "기본", imageId: null, prompt: "glass perfume bottle, soft refraction, pale blue, matte black background", note: "" }],
    sref: { keep: ["img2", "img1", "img9", "img2"], drop: [{ imageId: "img1", reason: "인물" }], sw: 2000 },
  });
  const { result } = postprocess(out, { aspectRatio: "4:5", mode: "combined", imageIds: ["img1", "img2"], attempts: 1 });
  const p = result.prompts[0].prompt;
  check("2. person, face, human 포함", ["person", "face", "human"].every((t) => noOf(p).includes(t)), p);
  check("2. 대상과 겹치는 'glass bottle'은 --no에 안 들어감", !noOf(p).includes("glass bottle"));
  check("2. woman은 --no에 들어감", noOf(p).includes("woman"));
  check("2. --ar 4:5 추가", p.includes("--ar 4:5"));
  check("2. sref keep 정리 (없는 id·중복·인물 제거)", JSON.stringify(result.sref.keep) === JSON.stringify(["img2"]), JSON.stringify(result.sref.keep));
  check("2. 인물 이미지는 뺄 목록에", result.sref.drop.some((d) => d.imageId === "img1"));
  check("2. sw 1000 이하로 제한", result.sref.sw === 1000);
}

// 3) 플레이스홀더 / 금지어 → hard issue
{
  const out = base({
    prompts: [{ label: "기본", imageId: null, prompt: "[subject], editorial collage, photo grain, white background --ar 3:4 --no text", note: "" }],
  });
  const { hardIssues } = postprocess(out, { aspectRatio: "3:4", mode: "combined", imageIds: [], attempts: 1 });
  check("3. 플레이스홀더 감지", hardIssues.some((i) => i.ko.includes("플레이스홀더")));
  check("3. 금지어 감지", hardIssues.some((i) => i.ko.includes("금지어")));
}

// 4) 글자 대상(ASCII) → text, letters 제외
{
  const out = base({
    subject: { en: "ASCII art cityscape", isPerson: false, isTextBased: true, isPhotographic: false },
    prompts: [{ label: "기본", imageId: null, prompt: "ASCII art cityscape, dense monospace grid, green on matte black background --ar 16:9 --no text, letters, logo", note: "" }],
  });
  const { result } = postprocess(out, { aspectRatio: "16:9", mode: "combined", imageIds: [], attempts: 1 });
  const no = noOf(result.prompts[0].prompt);
  check("4. 글자 대상이면 text, letters 제외", !no.includes("text") && !no.includes("letters") && no.includes("logo"), no.join(", "));
}

// 5) 개별 모드에서 이미지 프롬프트 누락 → hard issue
{
  const out = base({
    prompts: [{ label: "a", imageId: "img1", prompt: "subway map line graphic, white background", note: "" }],
  });
  const { hardIssues } = postprocess(out, { aspectRatio: "3:4", mode: "individual", imageIds: ["img1", "img2"], attempts: 1 });
  check("5. 개별 모드 누락 감지", hardIssues.some((i) => i.ko.includes("img2")));
}

// 6) 하이픈 단어·단어 수
{
  const { body, params } = parsePrompt("off-white, hand-drawn lines --ar 3:4 --no text, logo");
  check("6. 하이픈 단어 보존", body === "off-white, hand-drawn lines" && params.length === 2, body);
  check("6. 단어 수", wordCount(body) === 3);
}
// 7) 재현 키워드·팔레트 정리
{
  const out = base({
    analyses: [{ imageId: "img1", graphic: "", shape: "", style: "", ...D, flags: { hasPerson: true, hasText: false, hasObject: "grapes" } }],
    prompts: [{ label: "기본", imageId: null, prompt: "subway map line graphic, white background", note: "" }],
  });
  const { result } = postprocess(out, { aspectRatio: "3:4", mode: "combined", imageIds: ["img1"], attempts: 1 });
  const a = result.analyses[0];
  check("7. 키워드에서 오브젝트·인물 제거", JSON.stringify(a.keywords) === JSON.stringify(["glitch slicing", "halftone dots"]), JSON.stringify(a.keywords));
  check("7. 잘못된 hex 제거·대문자", a.palette?.length === 1 && a.palette[0].hex === "#7A2BFF");
}
// 8) 내 요청(wants) 반영 검사
{
  const wants = [
    { ko: "지하철 노선도 선 그래픽", en: "subway map line graphic" },
    { ko: "차갑고 정돈된", en: "cold orderly grid composition" },
    { ko: "구름 배경", en: "soft clouds behind" },
    { ko: "사람 없이", en: "no people" },
  ];
  const out = base({
    wants,
    analyses: [{ imageId: "img1", graphic: "", shape: "", style: "", ...D, flags: { hasPerson: false, hasText: false, hasObject: "clouds" } }],
    prompts: [
      { label: "기본", imageId: null, prompt: "subway map line graphics, cold orderly grid compositions, soft cloud behind, off-white background", note: "" },
      { label: "변형", imageId: null, prompt: "subway map line graphic, glitch slicing, off-white background", note: "" },
    ],
  });
  const { result, hardIssues } = postprocess(out, { aspectRatio: "3:4", mode: "combined", imageIds: ["img1"], attempts: 1 });
  check("8. 복수형·단수형 달라도 반영으로 인정", result.prompts[0].coverage!.every((c) => c.ok), JSON.stringify(result.prompts[0].coverage));
  check("8. 빠진 요청 감지 → 재생성", hardIssues.some((i) => i.ko.includes("프롬프트 2") && i.ko.includes("차갑고 정돈된")));
  check("8. '사람 없이' → --no people", noOf(result.prompts[0].prompt).includes("people"));
  check("8. 내가 원한 구름은 --no에 안 들어감", !noOf(result.prompts[0].prompt).includes("clouds"), noOf(result.prompts[0].prompt).join(", "));
}

console.log(failed ? `\n${failed}개 실패` : "\n모두 통과");
process.exit(failed ? 1 : 0);
