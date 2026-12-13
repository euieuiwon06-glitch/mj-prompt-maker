"use client";

export interface PreparedImage {
  key: string;
  name: string;
  mediaType: "image/jpeg";
  base64: string;
  /** 합계 용량이 클 때 대신 보내는 작은 버전 (긴 변 1024px) */
  base64Small: string;
  /** 썸네일 (히스토리 저장용, 긴 변 320px) */
  thumb: string;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name}을(를) 읽지 못했습니다.`));
    };
    img.src = url;
  });
}

function draw(img: HTMLImageElement, maxSide: number, quality: number): string {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  // 투명 PNG는 흰 바탕 위에 깐다 (JPEG 변환 시 검게 변하는 것 방지)
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

/** 긴 변 1568px 이하 JPEG로 줄여서 base64로 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const img = await loadImage(file);
  const full = draw(img, 1568, 0.88);
  const small = draw(img, 1024, 0.8);
  const thumb = draw(img, 320, 0.78);
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name,
    mediaType: "image/jpeg",
    base64: full.slice(full.indexOf(",") + 1),
    base64Small: small.slice(small.indexOf(",") + 1),
    thumb,
  };
}
