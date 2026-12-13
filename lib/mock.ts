import type { ModelOutput } from "./schema";
import type { GenerateRequest } from "./types";

/** MOCK_GENERATE=1 일 때 쓰는 예시 결과 (API 호출 없이 화면 확인용) */
export function MOCK_OUTPUT(req: GenerateRequest): ModelOutput {
  const ids = req.images.map((i) => i.id);
  const bg = req.tone === "dark" ? "matte black background" : "clean off-white background";
  const samples = [
    {
      graphic: "R·G 채널 4~6px 분리 + 가로 띠 글리치 밀림, 픽셀 블록 약 12px",
      shape: "중앙 덩어리가 프레임 60% 차지, 가로 띠 8~10개로 좌우 어긋남",
      style: "디지털 글리치 아트, 차갑고 날카로움",
      palette: [
        { hex: "#6B2BFF", name: "전기 보라", share: 45 },
        { hex: "#2BFF8F", name: "애시드 초록", share: 25 },
        { hex: "#F2F0EA", name: "오프화이트", share: 20 },
        { hex: "#141414", name: "먹색", share: 10 },
      ],
      medium: "디지털 래스터 + 데이터모싱 글리치",
      texture: "가로 스캔라인 2px 간격, 띠 경계에 미세 노이즈, 번짐 없음",
      composition: "정면 평면, 중앙 배치, 상하 여백 각 20%, 가로 리듬",
      light: "평면, 그림자 없음, 채널 분리 부분만 발광 느낌",
      keywords: ["horizontal glitch displacement", "RGB channel split", "chunky 12px pixel blocks", "scanline texture", "datamosh artifacts", "glitched grapes"],
      flags: { hasPerson: false, hasText: false, hasObject: "grapes" },
    },
    {
      graphic: "검정 바탕 위 형광 노랑 원형 망점, 망점 지름 프레임 폭의 약 2%",
      shape: "균일 격자 24×32, 가운데로 갈수록 망점 커짐",
      style: "레트로 LED 전광판, 미니멀",
      palette: [
        { hex: "#0E0E0E", name: "검정", share: 70 },
        { hex: "#F5F20A", name: "형광 노랑", share: 30 },
      ],
      medium: "벡터 도트 패턴",
      texture: "매끈한 평면, 도트 가장자리 살짝 글로우",
      composition: "전면 꽉 채움, 여백 없음, 방사형 크기 변화",
      light: "자체 발광 도트, 바탕은 완전 무광",
      keywords: ["LED dot matrix grid", "halftone size gradient", "neon yellow dots on black", "radial scale rhythm", "flat vector"],
      flags: { hasPerson: false, hasText: true, hasObject: null },
    },
    {
      graphic: "흑백 고대비, 굵은 필름 그레인, 하이라이트 날아감",
      shape: "인물 상반신 클로즈업, 오른쪽 1/3 배치",
      style: "다큐 흑백 사진, 무거운 무드",
      palette: [
        { hex: "#111111", name: "검정", share: 55 },
        { hex: "#8A8A8A", name: "회색", share: 30 },
        { hex: "#EDEDED", name: "흰색", share: 15 },
      ],
      medium: "흑백 필름 사진",
      texture: "굵은 은입자 그레인, 미세 블러",
      composition: "인물 오른쪽 1/3, 왼쪽 여백 50%",
      light: "측면 하드 라이트, 깊은 그림자",
      keywords: ["high contrast monochrome", "heavy film grain", "hard side light", "woman portrait"],
      flags: { hasPerson: true, hasText: false, hasObject: null },
    },
  ];
  const analyses = ids.map((id, i) => ({ imageId: id, ...samples[i % samples.length] }));
  const subj = "subway map line graphic";
  const individual = req.mode === "individual";
  return {
    subject: { en: subj, isPerson: false, isTextBased: false, isPhotographic: false },
    wants: [
      { ko: "지하철 노선도 선 그래픽", en: subj },
      { ko: "차갑고 정돈된 느낌", en: "cold orderly grid composition" },
      { ko: "형광 초록 포인트 하나", en: "single acid green accent" },
      { ko: "사람 없이", en: "no people" },
    ],
    intent: "지하철 노선 선 그래픽에 레퍼런스의 글리치·도트 질감을 입힌 차갑고 정돈된 포스터",
    analyses,
    roles: individual
      ? []
      : [
          { role: "쪼개지는 방식", from: ids.slice(0, 1), takes: "가로 띠 글리치 분리" },
          { role: "질감", from: ids.slice(1, 2), takes: "형광 하프톤 도트" },
        ],
    prompts: individual
      ? ids.map((id, i) => ({
          label: `${i + 1}번 기법`,
          imageId: id,
          prompt: `${subj}, cold orderly grid composition, single acid green accent, horizontal glitch displacement, RGB channel split, scanline texture, ${bg} --ar 1:1 --no text, letters`,
          note: "레퍼런스 한 장의 기법만 적용",
        }))
      : [
          {
            label: "기본",
            imageId: null,
            prompt: `${subj}, cold orderly grid composition, route lines filling the frame, single acid green accent, horizontal glitch displacement, RGB channel split, LED dot matrix grid, deep violet and off-white, scanline texture, flat light, ${bg} --ar 1:1 --v 7 --no text, letters, numbers, typography, logo`,
            note: "선 구조 위에 글리치와 도트를 반반",
          },
          {
            label: "선 비중 높인 버전",
            imageId: null,
            prompt: `${subj}, cold orderly grid composition, bold parallel route lines, sharp right-angle turns, single acid green accent, subtle RGB offset, sparse halftone, violet on ${bg}`,
            note: "질감을 줄이고 노선 선을 주인공으로",
          },
        ],
    sref: {
      keep: ids.filter((_, i) => i % 3 !== 2).slice(0, 4),
      drop: ids.filter((_, i) => i % 3 === 2).map((id) => ({ imageId: id, reason: "인물 형태를 끌고 옴" })),
      sw: 80,
    },
  };
}
