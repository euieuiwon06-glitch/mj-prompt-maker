// GitHub Pages용 정적 빌드 (output: export).
// API 라우트는 정적 빌드에 넣을 수 없어서, app/api를 뺀 복사본을 .pages-build/에서 빌드한 뒤 out/으로 가져온다.
// 사용: API_BASE=https://mj-prompt-maker.vercel.app node scripts/build-pages.mjs
import { execSync } from "node:child_process";
import { cpSync, existsSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

const apiBase = process.env.API_BASE;
if (!apiBase) {
  console.error("API_BASE(Vercel 주소)를 지정해주세요.");
  process.exit(1);
}
const root = process.cwd();
const tmp = path.join(root, ".pages-build");
rmSync(tmp, { recursive: true, force: true });
for (const f of ["app", "components", "lib", "package.json", "tsconfig.json", "next.config.ts", "postcss.config.mjs"]) {
  cpSync(path.join(root, f), path.join(tmp, f), { recursive: true, filter: (src) => !src.includes(`${path.sep}app${path.sep}api`) });
}
symlinkSync(path.join(root, "node_modules"), path.join(tmp, "node_modules"), "junction");
execSync("npx next build", { cwd: tmp, stdio: "inherit", env: { ...process.env, PAGES: "1", NEXT_PUBLIC_API_BASE: apiBase } });
rmSync(path.join(root, "out"), { recursive: true, force: true });
cpSync(path.join(tmp, "out"), path.join(root, "out"), { recursive: true });
writeFileSync(path.join(root, "out", ".nojekyll"), "");
rmSync(tmp, { recursive: true, force: true });
console.log(existsSync(path.join(root, "out", "index.html")) ? "out/ 준비 완료" : "out/index.html 없음");
