export type Mode = "combined" | "individual";
export type Tone = "auto" | "light" | "dark";

export const ASPECTS = ["1:1", "3:4", "4:5", "2:3", "9:16", "16:9"] as const;
export type Aspect = (typeof ASPECTS)[number];

export const MAX_IMAGES = 8;

export interface InputImage {
  id: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  base64: string;
}

export interface GenerateRequest {
  images: InputImage[];
  /** 만들고 싶은 것 (자유 서술) */
  brief: string;
  mode: Mode;
  aspectRatio: Aspect;
  tone: Tone;
}

export interface Flags {
  hasPerson: boolean;
  hasText: boolean;
  hasObject: string | null;
}

export interface PaletteColor {
  hex: string;
  name: string;
  /** 화면에서 차지하는 대략적 비율 (%) */
  share: number;
}

export interface Analysis {
  imageId: string;
  graphic: string;
  shape: string;
  style: string;
  // ↓ 재현용 상세 분석 (예전 히스토리에는 없을 수 있음)
  palette?: PaletteColor[];
  medium?: string;
  texture?: string;
  composition?: string;
  light?: string;
  /** 이 이미지의 기법을 재현하는 영어 미드저니 구문 (오브젝트 제외) */
  keywords?: string[];
  flags: Flags;
}

export interface Role {
  role: string;
  from: string[];
  takes: string;
}

export interface PromptItem {
  label: string;
  imageId: string | null;
  prompt: string;
  note: string;
  /** 서버 후처리에서 붙는 경고 (한국어) */
  warnings: string[];
  /** 내 요청(wants)이 이 프롬프트에 들어갔는지 */
  coverage?: { ko: string; ok: boolean }[];
}

export interface Want {
  ko: string;
  en: string;
}

export interface Sref {
  keep: string[];
  drop: { imageId: string; reason: string }[];
  sw: number;
}

export interface SubjectInfo {
  en: string;
  isPerson: boolean;
  isTextBased: boolean;
  isPhotographic: boolean;
}

export interface GenerateResult {
  subject: SubjectInfo;
  wants?: Want[];
  intent: string;
  analyses: Analysis[];
  roles: Role[];
  prompts: PromptItem[];
  sref: Sref;
  /** 서버 후처리 기록 (무엇을 고쳤는지) */
  fixes: string[];
  attempts: number;
}
