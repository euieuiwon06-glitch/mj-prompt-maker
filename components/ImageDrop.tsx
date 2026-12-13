"use client";

import { useRef, useState } from "react";
import type { PreparedImage } from "@/lib/resize";
import { MAX_IMAGES } from "@/lib/types";

interface Props {
  images: PreparedImage[];
  busy: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
}

export function ImageDrop({ images, busy, onAdd, onRemove }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const full = images.length >= MAX_IMAGES;

  const take = (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list).filter((f) => f.type.startsWith("image/"));
    if (files.length) onAdd(files);
  };

  return (
    <div>
      <button
        type="button"
        disabled={full}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!full) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!full) take(e.dataTransfer.files);
        }}
        className={[
          "flex w-full flex-col items-center justify-center gap-1 border border-dashed px-4 py-7 text-center transition-colors",
          over ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-ink/40",
          full ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        ].join(" ")}
      >
        <span className="text-sm font-medium">
          {full ? `최대 ${MAX_IMAGES}장을 모두 채웠어요` : "이미지를 끌어다 놓거나 클릭해서 올리기"}
        </span>
        <span className="text-xs text-muted">
          {busy ? "이미지 줄이는 중…" : `JPG · PNG · WEBP, 최대 ${MAX_IMAGES}장 · 긴 변 1568px로 자동 축소`}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />

      {images.length > 0 && (
        <ul className="mt-3 grid grid-cols-4 gap-2">
          {images.map((img, i) => (
            <li key={img.key} className="group relative aspect-square overflow-hidden border border-line bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.thumb} alt={img.name} className="h-full w-full object-cover" />
              <span className="absolute left-1 top-1 bg-ink/80 px-1.5 py-0.5 font-mono text-[10px] leading-none text-white">
                {i + 1}
              </span>
              <button
                type="button"
                onClick={() => onRemove(img.key)}
                aria-label={`${i + 1}번 이미지 삭제`}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-ink shadow-sm hover:bg-ink hover:text-white"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                  <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
