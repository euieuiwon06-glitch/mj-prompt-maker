"use client";

import type { Aspect, GenerateResult, Mode, Tone } from "./types";

export interface RunRecord {
  id: string;
  createdAt: number;
  subject: string;
  mode: Mode;
  aspectRatio: Aspect;
  tone: Tone;
  /** imageId → 썸네일 dataURL */
  thumbs: Record<string, string>;
  names: Record<string, string>;
  result: GenerateResult;
}

const KEY = "mj-prompt-maker:history";
const LIMIT = 20;

export function loadHistory(): RunRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as RunRecord[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** 최근 20개 저장. 용량이 넘치면 오래된 것부터 버리며 다시 시도 */
export function saveHistory(list: RunRecord[]): RunRecord[] {
  let next = list.slice(0, LIMIT);
  while (next.length > 0) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    } catch {
      next = next.slice(0, next.length - 1);
    }
  }
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* 저장소를 못 쓰는 환경 */
  }
  return next;
}
