import { z } from "zod";

/** 모델 출력 검증용 (Zod) */
export const ModelOutputSchema = z.object({
  subject: z.object({
    en: z.string().min(1),
    isPerson: z.boolean(),
    isTextBased: z.boolean(),
    isPhotographic: z.boolean(),
  }),
  wants: z.array(z.object({ ko: z.string(), en: z.string() })),
  intent: z.string(),
  analyses: z.array(
    z.object({
      imageId: z.string(),
      graphic: z.string(),
      shape: z.string(),
      style: z.string(),
      palette: z.array(z.object({ hex: z.string(), name: z.string(), share: z.number() })),
      medium: z.string(),
      texture: z.string(),
      composition: z.string(),
      light: z.string(),
      keywords: z.array(z.string()),
      flags: z.object({
        hasPerson: z.boolean(),
        hasText: z.boolean(),
        hasObject: z.string().nullable(),
      }),
    }),
  ),
  roles: z.array(
    z.object({ role: z.string(), from: z.array(z.string()), takes: z.string() }),
  ),
  prompts: z
    .array(
      z.object({
        label: z.string(),
        imageId: z.string().nullable(),
        prompt: z.string().min(1),
        note: z.string(),
      }),
    )
    .min(1),
  sref: z.object({
    keep: z.array(z.string()),
    drop: z.array(z.object({ imageId: z.string(), reason: z.string() })),
    sw: z.number(),
  }),
});

export type ModelOutput = z.infer<typeof ModelOutputSchema>;

const str = { type: "string" } as const;
const nullableStr = { anyOf: [{ type: "string" }, { type: "null" }] } as const;
const obj = (properties: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

/** API structured outputs용 JSON 스키마 (위 Zod 스키마와 같은 모양) */
export const MODEL_OUTPUT_JSON_SCHEMA: Record<string, unknown> = obj({
  subject: obj({
    en: str,
    isPerson: { type: "boolean" },
    isTextBased: { type: "boolean" },
    isPhotographic: { type: "boolean" },
  }),
  wants: { type: "array", items: obj({ ko: str, en: str }) },
  intent: str,
  analyses: {
    type: "array",
    items: obj({
      imageId: str,
      graphic: str,
      shape: str,
      style: str,
      palette: { type: "array", items: obj({ hex: str, name: str, share: { type: "integer" } }) },
      medium: str,
      texture: str,
      composition: str,
      light: str,
      keywords: { type: "array", items: str },
      flags: obj({
        hasPerson: { type: "boolean" },
        hasText: { type: "boolean" },
        hasObject: nullableStr,
      }),
    }),
  },
  roles: {
    type: "array",
    items: obj({ role: str, from: { type: "array", items: str }, takes: str }),
  },
  prompts: {
    type: "array",
    items: obj({ label: str, imageId: nullableStr, prompt: str, note: str }),
  },
  sref: obj({
    keep: { type: "array", items: str },
    drop: { type: "array", items: obj({ imageId: str, reason: str }) },
    sw: { type: "integer" },
  }),
});
