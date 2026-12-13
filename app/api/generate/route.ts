import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { z } from "zod";
import { MOCK_OUTPUT } from "@/lib/mock";
import { extractJson, postprocess, type Issue } from "@/lib/postprocess";
import { MODEL_OUTPUT_JSON_SCHEMA, ModelOutputSchema, type ModelOutput } from "@/lib/schema";
import { SYSTEM_PROMPT, buildRequestText } from "@/lib/systemPrompt";
import { ASPECTS, MAX_IMAGES, type GenerateRequest, type GenerateResult } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

const RequestSchema = z.object({
  images: z
    .array(
      z.object({
        id: z.string().regex(/^img\d+$/),
        mediaType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
        base64: z.string().min(10),
      }),
    )
    .min(1, "레퍼런스 이미지를 1장 이상 올려주세요.")
    .max(MAX_IMAGES, `이미지는 최대 ${MAX_IMAGES}장까지입니다.`),
  brief: z.string().trim().min(1, "만들고 싶은 것을 적어주세요.").max(2000, "요청은 2000자 이내로 적어주세요."),
  mode: z.enum(["combined", "individual"]),
  aspectRatio: z.enum(ASPECTS),
  tone: z.enum(["auto", "light", "dark"]),
});

const MODEL = process.env.CLAUDE_MODEL?.trim() || "claude-sonnet-5-5";
// 서버 쪽 거절 대비 폴백을 지원하는 모델에서만 켠다
const FALLBACK_MODELS = ["claude-sonnet-5-5", "claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1"];
const MAX_ATTEMPTS = 3;

class GenerateError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

async function callModel(client: Anthropic, req: GenerateRequest, retryNote?: string): Promise<string> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const img of req.images) {
    content.push({ type: "text", text: `Image ${img.id}:` });
    content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.base64 } });
  }
  content.push({
    type: "text",
    text: buildRequestText({
      brief: req.brief,
      mode: req.mode,
      aspectRatio: req.aspectRatio,
      tone: req.tone,
      imageIds: req.images.map((i) => i.id),
      retryNote,
    }),
  });

  const useFallback = FALLBACK_MODELS.includes(MODEL) && process.env.CLAUDE_FALLBACK !== "off";
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
    output_config: { format: { type: "json_schema", schema: MODEL_OUTPUT_JSON_SCHEMA } },
    ...(useFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
  });

  if (response.stop_reason === "refusal") {
    throw new GenerateError("모델이 이 요청을 거절했습니다. 레퍼런스나 요청 내용을 바꿔서 다시 시도해주세요.", 422);
  }
  if (response.stop_reason === "max_tokens") {
    throw new GenerateError("응답이 너무 길어 잘렸습니다. 이미지 수를 줄여서 다시 시도해주세요.");
  }
  return response.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("")
    .trim();
}

async function generate(req: GenerateRequest): Promise<GenerateResult> {
  const imageIds = req.images.map((i) => i.id);

  if (process.env.MOCK_GENERATE === "1") {
    const mock = MOCK_OUTPUT(req);
    return postprocess(mock, { aspectRatio: req.aspectRatio, mode: req.mode, imageIds, attempts: 1 }).result;
  }

  const client = new Anthropic();
  let retryNote: string | undefined;
  let lastIssues: Issue[] = [];
  let lastResult: GenerateResult | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const text = await callModel(client, req, retryNote);

    let parsed: ModelOutput;
    try {
      parsed = ModelOutputSchema.parse(extractJson(text));
    } catch (e) {
      console.warn(`[generate] attempt ${attempt}: 파싱 실패`, e instanceof Error ? e.message : e);
      // 파싱 실패는 한 번만 재시도
      if (attempt >= 2) throw new GenerateError("모델 응답을 해석하지 못했습니다. 다시 생성해주세요.");
      retryNote = "the previous output was not valid JSON for the schema. Output only the JSON object.";
      continue;
    }

    const { result, hardIssues } = postprocess(parsed, { aspectRatio: req.aspectRatio, mode: req.mode, imageIds, attempts: attempt });
    lastResult = result;
    lastIssues = hardIssues;
    if (hardIssues.length === 0) return result;

    console.warn(`[generate] attempt ${attempt}: 규칙 위반`, hardIssues.map((i) => i.ko));
    retryNote = hardIssues.map((i) => i.message).join("; ");
  }

  // 재시도 후에도 위반이 남은 경우: 플레이스홀더는 에러, 나머지는 경고와 함께 반환
  if (!lastResult) throw new GenerateError("결과를 만들지 못했습니다.");
  if (lastIssues.some((i) => i.ko.includes("플레이스홀더"))) {
    throw new GenerateError("재생성해도 플레이스홀더가 남았습니다. 만들고 싶은 것을 더 구체적으로 적어서 다시 시도해주세요.");
  }
  lastResult.fixes.push(...lastIssues.map((i) => `재시도 후에도 남은 문제: ${i.ko}`));
  return lastResult;
}

// GitHub Pages(정적 화면)에서 이 API를 부를 수 있게 허용
const ALLOWED_ORIGINS = ["https://euieuiwon06-glitch.github.io"];
function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-app-password",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export async function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request) {
  const res = await handle(request);
  for (const [k, v] of Object.entries(corsHeaders(request))) res.headers.set(k, v);
  return res;
}

async function handle(request: Request): Promise<Response> {
  // 배포본은 APP_PASSWORD로 잠가서 남이 내 API 키를 쓰지 못하게 한다
  const password = process.env.APP_PASSWORD;
  if (password && request.headers.get("x-app-password") !== password) {
    return NextResponse.json({ error: "비밀번호가 틀렸습니다.", needPassword: true }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 잘못됐습니다." }, { status: 400 });
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "입력값을 확인해주세요." }, { status: 400 });
  }

  if (process.env.MOCK_GENERATE !== "1" && !process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY가 없습니다. 로컬은 .env.local, 배포본은 Vercel 환경변수에 키를 넣어주세요." },
      { status: 500 },
    );
  }

  try {
    const result = await generate(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    let message = "알 수 없는 오류가 났습니다.";
    let status = 500;
    if (error instanceof GenerateError) {
      message = error.message;
      status = error.status;
    } else if (error instanceof Anthropic.AuthenticationError) {
      message = "API 키가 올바르지 않습니다. .env.local의 ANTHROPIC_API_KEY를 확인해주세요.";
      status = 401;
    } else if (error instanceof Anthropic.NotFoundError) {
      message = `모델(${MODEL})을 찾지 못했습니다. .env.local의 CLAUDE_MODEL을 확인해주세요.`;
      status = 404;
    } else if (error instanceof Anthropic.RateLimitError) {
      message = "요청이 많아 잠시 막혔습니다. 조금 뒤 다시 시도해주세요.";
      status = 429;
    } else if (error instanceof Anthropic.BadRequestError) {
      message = `요청이 거부됐습니다: ${error.message}`;
      status = 400;
    } else if (error instanceof Anthropic.APIConnectionError) {
      message = "Anthropic API에 연결하지 못했습니다. 네트워크를 확인해주세요.";
      status = 502;
    } else if (error instanceof Anthropic.APIError) {
      message = `API 오류 (${error.status}): ${error.message}`;
      status = error.status ?? 500;
    }
    console.error("[generate]", error);
    return NextResponse.json({ error: message }, { status });
  }
}
