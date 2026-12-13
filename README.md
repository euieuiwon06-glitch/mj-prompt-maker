# 레퍼런스 → 미드저니 프롬프트

레퍼런스 이미지를 올리고 **만들고 싶은 것**(대상·분위기·구도·색·쓰임새·빼고 싶은 것)을 자유롭게 적으면, 이미지마다 표현 기법을 분석해서 내 요청을 빠짐없이 담은 미드저니 프롬프트를 만들어 주는 개인용 웹앱.

## 실행

```bash
npm install
cp .env.local.example .env.local   # 키를 넣는다
npm run dev                        # http://localhost:5371
```

### API 키 설정 (`.env.local`)

| 변수 | 설명 |
|---|---|
| `ANTHROPIC_API_KEY` | 필수. [Claude Console](https://platform.claude.com) → API Keys에서 만든 키 |
| `CLAUDE_MODEL` | 선택. 기본값 `claude-sonnet-5-5` |
| `CLAUDE_FALLBACK` | 선택. `off`로 두면 서버 쪽 거절 폴백을 끈다 |
| `MOCK_GENERATE` | 선택. `1`이면 API를 부르지 않고 예시 결과를 돌려준다 (화면 확인용, 비용 없음) |

키는 서버 라우트(`/api/generate`)에서만 쓰고 브라우저로는 보내지 않는다. `.env.local`을 고친 뒤에는 서버를 다시 켠다.

## 배포

| 어디 | 주소 | 하는 일 |
|---|---|---|
| Vercel | https://mj-prompt-maker.vercel.app | 화면 + 생성 API (키는 Vercel 환경변수) |
| GitHub Pages | https://euieuiwon06-glitch.github.io/mj-prompt-maker/ | 화면만. 생성 요청은 Vercel API로 보냄 (CORS 허용) |

- Vercel 환경변수: `ANTHROPIC_API_KEY`, `APP_PASSWORD`(생성할 때 묻는 비밀번호, 남이 키를 쓰지 못하게), 선택 `CLAUDE_MODEL`
  - 키 넣기: `vercel env add ANTHROPIC_API_KEY production` → `npm run deploy:vercel`
- Vercel 재배포: `npm run deploy:vercel`
- Pages 재배포: `API_BASE=https://mj-prompt-maker.vercel.app npm run build:pages` → `out/`을 gh-pages 브랜치에 올림
- 배포본에서는 이미지 합계가 크면 긴 변 1024px 버전으로 자동 전환 (Vercel 요청 한도 4.5MB)

## 파일 구조

```
app/page.tsx                 한 페이지 UI (입력 · 결과 · 히스토리)
app/api/generate/route.ts    모델 호출 + 파싱 + 재시도
lib/systemPrompt.ts          시스템 프롬프트 (기획서 4번 규칙 전부)
lib/schema.ts                응답 JSON 스키마 (Zod 검증 + API structured outputs)
lib/postprocess.ts           서버 후처리 (--ar / --no / 플레이스홀더 / 금지어 / sref 정리)
lib/resize.ts                업로드 전 리사이즈 (긴 변 1568px JPEG)
lib/history.ts               localStorage 히스토리 (최근 20개)
lib/mock.ts                  MOCK_GENERATE=1 일 때 쓰는 예시 결과
scripts/check-postprocess.ts 후처리 규칙 검사 (npm run check, API 호출 없음)
```

## 기획서에 없어서 정한 것들

**입력: "대상" → "만들고 싶은 것" (자유 서술)**
- 모델이 요청을 요소별로 쪼개 `wants`(한국어 원문 + 그걸 보이게 만드는 영어 구문)로 정리한다. 분위기 형용사는 눈에 보이는 결정(구도·대비·색)으로 바꿔 쓴다.
- 우선순위: 내 요청 > 레퍼런스 기법. 요청한 색·분위기가 레퍼런스와 부딪히면 요청을 따른다.
- 서버가 프롬프트마다 각 요청 문구의 핵심 단어가 60% 이상 들어갔는지 검사하고, 빠졌으면 재생성한다. 결과 화면 프롬프트 아래에 요청별 ✓ / 빠짐이 표시된다.
- "사람 없이"처럼 피하고 싶은 것은 `--no`에 자동으로 들어간다. 내가 원한 것(예: 구름)은 레퍼런스 오브젝트여도 `--no`에 넣지 않는다.
- 요청을 다 담기 위해 본문 길이 한도를 40 → 60단어로 늘렸다 (초과는 경고만). 요소 수도 "핵심 4~6개" 대신 "요청 전부 + 레퍼런스 기법 3~5개".

**모델 호출**
- 응답은 API의 structured outputs(`output_config.format`, JSON 스키마)로 받는다. 모양이 강제되므로 파싱 실패가 거의 없고, 그래도 서버에서 Zod로 한 번 더 검증한다.
- 응답 스키마에 기획서 필드 외에 `subject`(`en`, `isPerson`, `isTextBased`, `isPhotographic`)를 추가했다. 서버가 `--no`를 보강할 때 "대상이 사람인지 / 글자를 다루는지 / 사진이 필요한지"를 알아야 하기 때문.
- `claude-sonnet-5-5` 등 지원 모델에서는 서버 쪽 거절 폴백(`fallbacks: "default"`)을 켜 둔다. 안전 분류기가 드물게 요청을 거절해도 다른 모델이 이어서 답한다. 끄려면 `CLAUDE_FALLBACK=off`.
- 시도는 최대 3번: 파싱 실패는 1번만 재시도, 규칙 위반은 위반 내용을 알려주고 재생성.

- 이미지별 분석은 재현할 수 있을 만큼 구체적으로 받는다: 그래픽·형상·스타일 3줄(기법 이름 + 수치) 외에 팔레트(hex·색 이름·비율 %), 매체, 질감, 구도, 빛, 영어 재현 키워드 5~8개. 프롬프트는 이 키워드와 색 이름으로 쓰게 한다.

**서버 후처리 (`lib/postprocess.ts`)**
- 재현 키워드에서 레퍼런스 오브젝트·인물 단어는 뺀다. 팔레트는 올바른 hex만 남긴다.
- `--ar`은 항상 사용자 선택값으로 교체, `--v`와 `--sref/--sw/--style/--stylize`는 제거 (sref는 따로 추천).
- `--no`는 모델이 쓴 것에 아래를 합친다 (중복 제거).
  - 기본 `text, letters, numbers, typography, logo` — 대상이 글자를 다룰 때(ASCII 등)만 `text, letters`를 뺀다
  - 레퍼런스에 인물이 있고 대상이 사람이 아니면 `person, face, human`
  - 레퍼런스의 구체적 오브젝트 중 대상 문구에 없는 것 (예: `grapes`). 대상과 단어가 겹치면(대상 "glass perfume bottle" ↔ 오브젝트 "glass bottle") 넣지 않는다
- 재생성 대상: 플레이스홀더(`[ ]`, `{ }`, `< >`, "subject"), 금지어(`photo`, `collage`, `editorial`, `portrait` — 대상이 사진일 때 제외), 레퍼런스 오브젝트가 본문에 들어간 경우, 개별 모드에서 이미지 프롬프트 누락.
- 재시도 후에도 플레이스홀더가 남으면 에러. 나머지 위반은 결과와 함께 경고 뱃지로 보여준다.
- 본문 60단어 초과는 재생성하지 않고 경고만.
- sref: 없는 id·중복 제거, 최대 3장, 대상이 사람이 아니면 인물 이미지는 무조건 "뺄 이미지"로 옮긴다, `--sw`는 0~1000.
- 무엇을 고쳤는지는 결과 맨 아래 "서버에서 자동으로 고친 내용"에서 볼 수 있다.

**화면**
- 결과는 자주 쓰는 순서로 배치: 의도 → 최종 프롬프트 → 변형 → sref 추천 → 역할 분배 → 이미지별 분석.
- 개별 모드에서는 "최종 프롬프트/변형" 대신 이미지별 프롬프트 목록을 보여준다.
- 이미지 id는 올린 순서대로 `img1`~`img8`, 화면에서는 썸네일 위 번호로 표시.
- 업로드 이미지는 전부 JPEG(품질 0.88)로 변환. 투명 PNG는 흰 바탕에 깐다.
- 히스토리에는 결과 + 320px 썸네일만 저장한다 (원본은 용량 때문에 저장하지 않음). 히스토리 항목을 누르면 결과와 입력값(대상·모드·비율·톤)이 돌아오고, "전체 다시 생성"은 지금 올라가 있는 이미지로 다시 만든다. 저장 공간이 차면 오래된 것부터 버린다.
- 입력칸에서 Ctrl/⌘ + Enter로 생성.
- 포트 5371.

## 검사

```bash
npm run check   # 후처리 규칙 19개 (기획서 8번 테스트 케이스를 모델 출력 예시로 재현)
npm run build   # 타입 검사 + 빌드
```

실제 모델로 하는 테스트(기획서 8번)는 키를 넣은 뒤 화면에서 직접 돌린다.

1. 포도 글리치 이미지 + "지하철 노선도 선 그래픽" → 본문에 grapes 없음, `--no`에 grapes
2. 인물 사진 + "유리 향수병" → `--no`에 person, face, sref "뺄 이미지"에 인물 사진
3. 한국어 대상 → 프롬프트는 영어
