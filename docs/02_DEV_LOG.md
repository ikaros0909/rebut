# 개발 로그

> 개발 중 결정, 변경, 막힌 지점, 해결 방법을 시간순으로 기록.  
> "왜 이렇게 만들었지?" 질문이 나올 때 가장 먼저 보는 문서.

---

## 작성 규칙
- 새 결정 / 변경 / 막힌 지점이 생기면 **즉시** 추가
- 날짜 + 한 줄 요약 + 본문
- 컨셉 위배 가능성이 있는 결정은 [`00_CONCEPT.md`](./00_CONCEPT.md) §9의 5가지 질문을 거쳤는지 명시

---

## 2026-05-29 — AI 자동 토픽 핫함 메커니즘: 프레이밍 + 캘린더 컨텍스트

### 배경
매일 cron 으로 자동 생성되는 토픽은 안전(시사·인물 비방 회피)을 위해 에버그린 호불호 카테고리로 한정되어 있다(`topic-suggest.ts`). 그런데 토픽이 무난하면 라운드 참여도가 평준화되는 우려 — 그렇다고 "지금 핫이슈를 자동 채택"하는 건 CONCEPT §6 Anti-goals 위배(정치·종교·시사 금지) + 명예훼손/AI 환각/재난 직후 사고 리스크.

### 결정
핫이슈 끌어오는 대신 **에버그린 안에서 토픽 자체의 온도를 끌어올린다**. 두 가지 메커니즘:

1. **프레이밍 규칙** — 같은 카테고리도 단어 선택이 토론 온도를 결정한다는 가설. 사실 질문 대신 갈등·판단·관계 동사 + 1인칭/판단형 어미("손절각인가", "선 넘은 건가", "민폐인가" 등)를 강제. before/after 예시 3쌍을 시스템 프롬프트에 박음.
2. **시간 컨텍스트 (시사 아님)** — KST 양력 캘린더 hook 만 사용. 요일(월요병/불금), 계절, 월별 마커(가정의달·연말정산·수능·송년회 등). 시즌은 "분위기"로만 활용, 시사·뉴스·인물·사건은 그대로 금지.

### 컨셉 영향
- §6 Anti-goals 침범 없음 — 시사 카테고리는 시스템 프롬프트에 명시적으로 재차 금지(재난·사고·범죄 추가).
- §9 5가지 질문:
  1. 메커니즘 침범? — ❌. 토픽 생성기만 손댐.
  2. Anti-goals? — ❌. 시즌 hook 은 분위기, 시사·인물 금지 강화.
  3. 가설 검증 이탈? — ❌. "메커니즘 자체가 콘텐츠"라는 가설을 더 잘 검증할 수 있게 됨 (토픽 변수 통제 향상).
  4. 새 기능? — 아님. 기존 `suggestTopic()` 의 프롬프트·시그니처 보강.
  5. 없어도 MVP 검증 가능? — 가능하지만 자동 cron 으로 매일 토픽이 올라오는 상황에서 평준화 리스크가 직접적이라 진행.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/ai/calendar-context.ts` (신규) | KST 양력 캘린더 hook 빌더. 요일·계절·월별 마커. 음력 명절은 후속. |
| `src/lib/ai/topic-suggest.ts` (수정) | SYSTEM_PROMPT 에 프레이밍 규칙 + 시간 컨텍스트 지침 추가. `suggestTopic({ targetDate })` 시그니처. temperature 0.8 → 0.9. fallback 풀도 갈등 동사형으로 교체. |
| `src/lib/scheduler.ts` (수정) | `autoCreateNextTopic()` 가 `target` 시각을 `suggestTopic` 에 주입. |
| `src/app/api/admin/topics/suggest/route.ts` (수정) | 어드민 추천 버튼도 `nextDailyDrop()` 기준 캘린더 적용. |

### 보류 (다음 스텝 후보)
- **메타게임 레이어** — 주간 챔피언/연속 격파/카테고리 마스터. 토픽 의존성을 더 깨려면 필요. 스키마·UI 변경 동반.
- **유저 토픽 제안 큐** — AI 자동은 큐가 비었을 때 fallback 으로 격하. ownership 이 retention 동력.
- **음력 명절(설/추석) 매핑** — 연도별 데이터 테이블 필요.

---

## 2026-05-29 — AppSetting 도입: 비밀/운영값 DB 관리 + AES-256-GCM 암호화

### 배경
`.env` 의 6개 변수 중 4개를 어드민 모드에서 관리할 수 있게 옮김:
- 비밀: `OPENAI_API_KEY`, `GOOGLE_API_KEY` (AES-256-GCM 암호화 저장)
- 평문: `DAILY_MATCH_START_KST`, `USE_MOCK_AI`
- `.env` 잔류: `ENABLE_CRON`, `PRISMA_DEBUG` (프로세스 시작 시 1회 읽힘 → DB로 옮겨도 재시작 필요해서 실익 없음)

### 결정
- **마스터키 위치**: `.env` 의 `SETTINGS_MASTER_KEY` (32바이트 base64). DPAPI/Vault 대신 단순/이식성 우선. 키 분실 시 모든 암호문 무효 → 별도 백업 권장.
- **암호화 알고리즘**: AES-256-GCM. 출력 포맷 `base64(iv(12B) || authTag(16B) || ciphertext)` → 단일 `String` 컬럼 저장.
- **단일 키 모델**: 설정당 1개. 다중 키/폴백/로테이션은 V2 로.
- **캐시 정책**: 프로세스 메모리 30초 TTL, 동일 키 inflight Promise 공유. `setSetting()` 시 해당 키만 무효화. 30초 = DB 부하 ↓ + 변경 반영 지연 ↑ 의 절충.
- **fallback 체인**: DB 값 → `.env` 동일 키 → catalog `defaultValue` → null. 마이그레이션 호환을 위해 `.env` 잔존값은 계속 동작.
- **OpenAI/Gemini 클라이언트**: 캐시 유지하되 키 값 변경 감지 시 재생성 (`_cachedKey` 비교). DB 에서 키 바꾸고 30초+ 후엔 새 키로 재발급.
- **`DAILY_MATCH_START_KST` wire-up**: 기존엔 .env 선언만 있고 미사용 → `src/instrumentation.ts` 가 startup 시 읽어 cron 패턴(`startDay`/`closeDay`/`autoTopic`) 동적 생성. 형식 오류 시 20:00 fallback. 변경 후 서버 재시작 필요 (cron 은 startup binding).
- **UI 마스킹**: 비밀값은 어드민 페이지에 `sk-pr…xyz9` 형태로만 노출. 원문은 한 번도 클라이언트로 보내지 않음.
- **빈 문자열 = 삭제**: 어드민이 값을 비우면 DB 에 null 저장 → fallback 체인 재가동.

### 컨셉 영향
영향 없음. 인프라/운영 도구. 메인 매치 메커니즘은 그대로.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `prisma/schema.prisma` (수정) | `AppSetting` 모델 추가 |
| `prisma/migrations/20260529044159_add_app_setting/` | 마이그레이션 |
| `src/lib/settings/crypto.ts` | AES-256-GCM `encryptSecret`/`decryptSecret`/`maskSecret` |
| `src/lib/settings/catalog.ts` | 관리 대상 키 카탈로그 (isSecret/category/restartRequired/envFallback/defaultValue) |
| `src/lib/settings/service.ts` | `getSetting`/`requireSetting`/`setSetting`/`listSettings` + TTL 캐시 |
| `src/lib/ai/openai.ts` (수정) | `process.env.OPENAI_API_KEY` → `requireSetting` + 키 변경 감지 |
| `src/lib/ai/gemini.ts` (수정) | 동상 |
| `src/lib/ai/provider.ts` (수정) | `USE_MOCK_AI` 를 `getSetting` 으로 |
| `src/lib/ai/moderation.ts` (수정) | 동상 |
| `src/lib/ai/judge.ts` (수정) | 동상 |
| `src/lib/ai/topic-suggest.ts` (수정) | 동상 |
| `src/instrumentation.ts` (수정) | startup 시 `DAILY_MATCH_START_KST` 읽어 cron 패턴 생성 |
| `src/app/api/admin/settings/route.ts` | GET 리스트 / PATCH 단일 키 업데이트, HH:mm/boolean 검증 |
| `src/app/admin/settings/page.tsx` | 카테고리별 그룹 표시 + 마스터키 미설정 경고 |
| `src/app/admin/settings/settings-table.tsx` | 클라이언트 행 컴포넌트, password 입력 + 마스킹 미리보기 |
| `src/app/admin/layout.tsx` (수정) | 어드민 nav 에 "설정" 추가 |
| `.env.example` (수정) | `SETTINGS_MASTER_KEY` 신설, 어디서 관리하는지 주석 정리 |

### 후속
- 어드민 모드 > 설정에서 OpenAI/Gemini 키 등록 → DB 저장 검증
- 마스터키 운영 백업 절차 (V1.1 운영 매뉴얼)
- `ENABLE_CRON`/`PRISMA_DEBUG` 까지 DB 로 옮기는 건 보류 — 재시작 필요 패턴이라 의미 없음

---

## 2026-05-29 — 부가 도구 카테고리 신설 (라이브 토론 추가)

사용자가 글로벌 네비에 "토론" 메뉴 추가 요청. 외부 이너뷰밋 솔루션 API 호출 → 팝업 토론.  
**컨셉 침범 가능성 큰 변경이라 §9 5가지 질문 명시적으로 거침:**

| # | 질문 | 결과 |
|---|---|---|
| 1 | "정체 숨김 + 공개" 메커니즘 강화? | ❌ — 사용자 만든 방+초대 = 정체 처음부터 노출 |
| 2 | "매일 밤 8시 단일 드롭" 리듬 보호? | ❌ — 언제든 방 생성 = Wordle 모델 정반대 |
| 3 | "60초 텍스트" 단위 유지? | ❌ — 라이브 화상 솔루션 사용 |
| 4 | Anti-goals 침범하지 않음? | ❌ — "실시간 음성" 직접 침범 |
| 5 | 이 변경 없이도 가설 검증 가능? | ✅ — 가능 |

5/5 ❌ → 원안대로면 거절.

**사용자가 헌법 수정으로 진행 결정.** 명시적 합의 결과:
- 위상: **부가 도구** (메인 매치는 그대로 튜링 아레나)
- 전적 연결: **안 함** (가설 검증 노이즈 차단)
- 방 생성 권한: **로그인 사용자 전체**

**헌법 변경:**
1. `00_CONCEPT.md` §6 — "실시간 음성" anti-goal 에 "메인 매치 한정. 외부 솔루션 부가 도구는 허용" 단서 추가.
2. `00_CONCEPT.md` §9 — "부가 도구" 예외 카테고리 신설. §9의 1·2·3 질문 면제, 단 §6 / §3 은 부가 도구도 침범 금지. 전적·랭킹 연결 금지 명시.
3. `01_MVP_SPEC.md` §2bis — 부가 도구 섹션 추가. 라이브 토론 스펙(공개/비공개 방, 외부 API 호출, 전적 분리) 정의.

실제 구현은 이너뷰밋 API 명세 도착 후 진행. 현 시점에서는 글로벌 네비 메뉴와 placeholder 페이지만 추가.

---

## 2026-05-28 — 페르소나 모델 교체 (reasoning 회피)

`scripts/test-ai.ts` 스모크 테스트에서 5개 페르소나 중 3개 실패 확인:
- `gpt-5-mini` (혁명가/협상가): reasoning 모델이라 `max_completion_tokens=500` 한도를 thinking 으로 다 써버려 본문 0자
- `gemini-2.5-flash` (검사): 동일하게 thinking budget 이 max 토큰을 잠식해 19토큰만 응답
- `gemini-2.0-flash` (감성): 신규 API 키에 대해 404 deprecation

**결정**: non-reasoning 모델로 교체. REBUT 의 "60초 입론" 컨셉상 깊은 추론보다 빠른 응답이 더 맞음.
- 혁명가/협상가: `gpt-5-mini` → `gpt-4.1-mini`
- 검사: `gemini-2.5-flash` → `gemini-2.5-flash-lite` (thinking 기본 OFF)
- 감성: `gemini-2.0-flash` → `gemini-flash-lite-latest` (이 키로 살아있는 lite 계열)

재시험에서 5종 다 자연스러운 페르소나 톤으로 입론 생성 확인.

## 2026-05-28 — 프로젝트 시작

### 컨셉 합의
5라운드의 비판적 토론을 거쳐 v6 (튜링 아레나) 컨셉 확정.
원안의 "AI vs 인간 토론"에서 **"정체 숨김 + 매치 후 공개"** 메커니즘으로 진화.

핵심 약속: **Tell AI From Human** (AI를 이기는 게 아니라 분간하는 게임)

### 문서 구조
- `00_CONCEPT.md` — 변하지 않는 헌법
- `01_MVP_SPEC.md` — 4주 빌드 스펙
- `02_DEV_LOG.md` — 이 문서 (진행 로그)

### 핵심 결정 사항
| 항목 | 결정 | 메모 |
|---|---|---|
| DB | 로컬 PostgreSQL (사용자 설치 완료) | 사용자가 `.env`에 직접 `DATABASE_URL` 입력 |
| 인증 | NextAuth.js v5 (Auth.js) | 이메일+비밀번호로 시작, 소셜은 후속 |
| AI | OpenAI + Google Gemini (사용자 키 보유) | 사용자가 `.env`에 직접 키 입력. 봇별로 모델 분산 |
| 패키지 매니저 | pnpm | |
| UI | Tailwind + shadcn/ui | |
| 배포 | 미정 (개발은 로컬) | |

### 컨셉상 추가 결정
**봇마다 다른 LLM을 쓴다.** 이유: 응답 패턴 단일화 방지 → 사용자가 패턴 학습으로 봇 식별하는 것 차단. `lib/ai/provider.ts` 추상화 레이어로 호출.

### Day 1 진행 — Foundation 완료
- ✅ Node 22.14 / pnpm 10.13 확인
- ✅ Next.js **16.2.6** + React 19.2 + Tailwind v4 + TypeScript 스캐폴딩
  - 폴더명이 대문자 "Rebut"이라 npm naming 위반 → 임시 폴더 `rebut-tmp`로 스캐폴드 후 이동
- ✅ 의존성 설치
  - 런타임: `@prisma/client`, `next-auth@beta(v5)`, `@auth/prisma-adapter`, `openai`, `@google/generative-ai`, `bcryptjs`, `zod`, `date-fns`
  - 개발: `prisma`, `tsx`
- ✅ `package.json` 스크립트 추가: `prisma:gen`, `prisma:mig`, `prisma:studio`, `prisma:reset`, `db:seed`
- ✅ `.env.example` 작성 — 사용자가 `.env` 채워야 함
- ✅ `.gitignore`에 `!.env.example` 추가
- ✅ Prisma 스키마 작성 (`prisma/schema.prisma`)
  - User / Account / Session / VerificationToken (NextAuth)
  - Topic + TopicStatus enum
  - Bot (AI 페르소나 5종 메타데이터)
  - Submission + AuthorType enum (USER | BOT)
  - Match + MatchStatus enum
  - Vote + VoteChoice enum (시청 시간 검증 필드 포함, AI 식별 추측 필드 포함)
  - RematchRequest
- ✅ Prisma 클라이언트 싱글톤 (`src/lib/prisma.ts`)
- ✅ `CLAUDE.md` — 향후 Claude 세션이 항상 `docs/` 먼저 읽도록 가이드

### 다음 단계 — 사용자 대기
1. ⏸️ 사용자가 `.env.example` → `.env` 복사 후 값 채워야 함:
   - `DATABASE_URL` (로컬 PostgreSQL 접속 정보)
   - `AUTH_SECRET` (랜덤 문자열)
   - `OPENAI_API_KEY`, `GOOGLE_API_KEY`
2. 그 후 `pnpm prisma:mig --name init` 으로 초기 마이그레이션
3. NextAuth v5 설정 (`auth.ts`)
4. 회원가입 / 로그인 페이지
5. 어드민용 Topic 등록 페이지

### 기록할 만한 결정
- **Match.aiVerdict 는 JSON 컬럼**으로 저장 — 점수 구조가 진화할 수 있어 유연성 우선
- **Vote 모델에 guessedBlueIsAi/guessedRedIsAi** 추가 — 심판 정체성 시스템(컨셉 §5)을 위한 데이터 수집
- **RematchRequest.targetUserId 는 nullable** — 상대가 봇이면 다음날 같은 봇으로 매칭 가능
- **Bot.modelKey 는 문자열** ("openai:gpt-5-mini" 형식) — AI 추상화 레이어가 파싱

### Prisma 7 Breaking Change 대응
첫 마이그레이션 시도에서 발견: **Prisma 7에서는 `datasource db { url = env("DATABASE_URL") }` 패턴이 제거됨.**

대응:
1. `prisma/schema.prisma` 의 `datasource db` 에서 `url` 줄 제거 (provider 만 남김)
2. `prisma.config.ts` 신규 생성 — `defineConfig({ datasource: { url: process.env.DATABASE_URL } })`
3. `@prisma/config` 가 `.env` 를 자동 로드하지 않음 → `process.loadEnvFile()` (Node 20.6+) 으로 직접 로드
4. PrismaClient 도 `adapter` 필수 → `@prisma/adapter-pg` + `pg` 설치 → `src/lib/prisma.ts` 가 `PrismaPg` 어댑터로 연결
5. 추가 패키지: `@prisma/adapter-pg`, `pg`, `@types/pg`

또한 `pnpm config set --location project` 가 잘못된 `pnpm-workspace.yaml` 을 만들어 install 깨짐 — 삭제 후 `package.json` 의 `pnpm.onlyBuiltDependencies` 로 통일.

### Tailwind v4 메모
스캐폴딩이 Tailwind **v4** (`@tailwindcss/postcss`) 로 됐다. v3 와 차이:
- `tailwind.config.js` 없음 (PostCSS 기반)
- `globals.css` 에서 `@import "tailwindcss"` 로 사용
- shadcn/ui 설치 시 v4 호환 옵션 필요할 수 있음 — 설치 시점에 확인

### Windows + pnpm symlink + Turbopack 충돌
첫 `pnpm dev` 시도에서 다음 에러:
> Error: Next.js inferred your workspace root, but it may not be correct.
> We couldn't find the Next.js package (next/package.json) from the project directory: D:\DevRoot\rebut\src\app

원인 분석:
- pnpm 기본값(`node-linker=isolated`)은 `node_modules/next` 를 `node_modules/.pnpm/next@.../node_modules/next` 로 **junction**(Windows 디렉터리 심볼릭링크)으로 연결.
- Next.js 16 의 Turbopack 은 Rust 기반 파일 해석기에서 Windows junction 을 일관되게 follow 하지 못해 `next/package.json` 해석 실패.
- 부수적으로 Turbopack 이 경로를 소문자로 정규화 (`D:\DevRoot\rebut`) 하는 것도 관찰됐지만 핵심 원인은 symlink.

해결:
- `.npmrc` 에 `node-linker=hoisted` 추가 → `node_modules/` 에 실제 파일 직접 배치
- `node_modules` 삭제 후 재설치 → Prisma 클라이언트 재생성
- 결과: `pnpm dev` 성공, `GET / → HTTP 200`

남은 메모:
- "Slow filesystem detected" 경고 발생 (D 드라이브) — 무시 가능
- hoisted 방식은 디스크 사용량은 더 크지만 호환성 ↑
- `next.config.ts` 의 `turbopack.root` 임시 설정은 제거 (불필요)

### 동작 확인 (2026-05-28 첫 스모크 테스트)
- ✅ `pnpm prisma:mig --name init` 성공 → `prisma/migrations/20260528005135_init/migration.sql` 생성
- ✅ `pnpm dev` 성공 (Next.js 16.2.6 / Turbopack)
- ✅ `GET http://localhost:3000/` → HTTP 200 (기본 Next.js 페이지)

### Foundation 완료. 다음: NextAuth v5 설정 + 회원가입/로그인

---

## 2026-05-28 — Week 1, 인증 구축

### 결정
- **세션 전략**: JWT only (Credentials Provider + JWT). PrismaAdapter 는 V2 OAuth 추가 시 도입.
- **회원가입 흐름**: 별도 `/api/auth/sign-up` 엔드포인트 (Credentials 는 가입 자체를 제공 안 함). 가입 직후 `signIn()` 자동 호출 → 홈으로.
- **shadcn/ui 는 보류**: 인증 폼은 raw Tailwind 로 빠르게. 매치 페이지(복잡 UI) 진입 시 도입.
- **UI 톤**: 다크 무대 톤 고정 (`bg-black`). 컨셉이 "정체 숨김 + 공개"이므로 어두운 무대 메타포 강화.
- **검증 라이브러리**: zod v4. Korean 메시지로 작성.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/validations/auth.ts` | zod 스키마 (signUp/signIn), 닉네임 한글/영문/숫자/_ |
| `src/lib/auth.ts` | Auth.js v5 설정 (Credentials + JWT, jwt/session 콜백에 id/nickname 박음) |
| `src/types/next-auth.d.ts` | Session/JWT 타입 확장 |
| `src/app/api/auth/[...nextauth]/route.ts` | NextAuth handlers re-export |
| `src/app/api/auth/sign-up/route.ts` | 가입 API (bcrypt hash + 중복 처리) |
| `src/app/(auth)/layout.tsx` | 다크 무대 톤 인증 레이아웃 |
| `src/app/(auth)/sign-in/page.tsx` | 로그인 폼 (Suspense + useSearchParams callbackUrl) |
| `src/app/(auth)/sign-up/page.tsx` | 가입 폼 + 자동 로그인 |
| `src/components/session-provider.tsx` | SessionProvider 래퍼 |
| `src/app/layout.tsx` | 메타데이터 한국어화, Providers 주입 |
| `src/app/globals.css` | 다크 톤 고정 |
| `src/app/page.tsx` | 홈 — 로그인 상태 분기, 로그아웃은 server action |

### 발견한 이슈
- **Prisma 7 P2002 `meta.target` 형식이 불안정**: string[] / string / undefined 가 환경마다 다름. 닉네임 dup인지 이메일 dup인지 정확히 가리려 message 텍스트 파싱까지 시도했지만 메시지에 "nickname" 이 항상 포함되는 듯해 신뢰 불가.
  - 임시 처리: 통합 메시지 "이미 사용 중인 이메일 또는 닉네임 입니다." + console.error 로 진단 정보 보존.
  - 향후 개선안: 가입 전 사전 조회 (`findFirst({ where: { OR: [{email}, {nickname}] } })`) 로 정확한 필드 안내. UX 위해 V1.1 에서 적용.

### 스모크 테스트 결과 (curl)
- ✅ `GET /` → 200 (signed out)
- ✅ `GET /sign-up`, `/sign-in` → 200
- ✅ `POST /api/auth/sign-up` (정상) → 201, user 반환
- ✅ 중복 가입 차단 → 409
- ✅ Validation 실패 → 400, fieldErrors 동봉
- ✅ `POST /api/auth/callback/credentials` → 302 (Auth.js redirect)
- ✅ `GET /api/auth/session` (로그인 후) → user.id, user.nickname 포함

### Week 1 진행률
- ✅ Next.js + Prisma + Postgres 세팅
- ✅ User 모델 + 회원가입/로그인
- ⏸ Topic 모델 + 어드민 입력 화면 (다음 작업)
- ⏸ 봇 5종 프롬프트 정의 + AI provider 추상화

### 다음 단계
1. AI provider 추상화 레이어 (`src/lib/ai/provider.ts`) — OpenAI/Gemini 통합 호출
2. 봇 5종 시드 (혁명가/검사/팩트폭격/감성/협상가) — `prisma/seed.ts`
3. Topic 모델 등록 API + 어드민 페이지 (간단한 화면)
4. (사용자 확인 후) AI 톤 검수 프롬프트 작성

---

## 2026-05-28 — Week 1, AI provider 추상화 + 봇 시드

### 결정
- **modelKey 포맷**: `"provider:model"` (예: `"openai:gpt-5-mini"`). DB 컬럼이 단순 문자열이라 페르소나/모델 매핑이 시드/어드민 화면에서 자유로움.
- **provider 5종**: `openai`, `google`, `mock` (+ 향후 `anthropic`, `xai` 등 손쉽게 추가 가능)
- **mock 모드**: `USE_MOCK_AI=true` 전역 스위치. seed/CI/UI 흐름 테스트 시 비용 0.
- **페르소나-모델 의도적 분산** (2026-05-28 갱신: 구형 `gpt-4o-mini` / sunset 예정 `gemini-1.5-flash` 제거. 모델 분산 2종 → 4종으로 강화):
  | 페르소나 | 모델 | 이유 |
  |---|---|---|
  | 혁명가봇 | openai:gpt-5-mini | 강한 도덕적 호소, 최신 OpenAI |
  | 검사봇 | google:gemini-2.5-flash | 분석적 토널리티, 최신 Gemini |
  | 팩트폭격봇 | openai:gpt-4.1-mini | 짧고 강한 응답, OpenAI 내 다른 어투 |
  | 감성봇 | google:gemini-2.0-flash | 부드러운 결, Gemini 내 다른 세대 |
  | 협상가봇 | openai:gpt-5-mini | 양면적 톤 |
  → 모델 분산이 핵심: 사용자가 "GPT 특유 어투"로 봇 식별하는 걸 차단
- **휴머나이즈 공통 지침** (`HUMANIZE_SUFFIX`): 모든 페르소나 system prompt 끝에 붙음. 대화체 어미·약간의 입말·완벽 구조 금지·욕설 금지·정치/시사 회피·200~400자 분량.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/ai/types.ts` | `ChatRequest/Response`, `parseModelKey()` |
| `src/lib/ai/openai.ts` | OpenAI 어댑터 (지연 클라이언트 초기화) |
| `src/lib/ai/gemini.ts` | Google Gemini 어댑터 (history → sendMessage 분해) |
| `src/lib/ai/mock.ts` | 결정적 가짜 응답 (seed 기반 의사난수) |
| `src/lib/ai/provider.ts` | `chat(modelKey, req)` 단일 진입점 |
| `src/lib/ai/personas.ts` | 5종 페르소나 정의 + `findPersona()` |
| `prisma/seed.ts` | 봇 5종 upsert + 샘플 주제 1개 |
| `scripts/test-ai.ts` | CLI 스모크 (`pnpm tsx scripts/test-ai.ts`) |

### 스모크 테스트 결과
- ✅ `pnpm db:seed` — 봇 5종 + 주제 1개 정상 시드
- ✅ `USE_MOCK_AI=true pnpm tsx scripts/test-ai.ts` — 5개 페르소나 모두 호출 성공, 결정적 가짜 응답 반환

### 미확인 (사용자 결정 필요)
- ⏸ 실제 OpenAI / Gemini API 호출 검증 — 소액이지만 비용 발생. 사용자가 OK 하면 `USE_MOCK_AI=false` 로 재실행해 5개 봇 실제 응답 한 번 점검.

---

## 2026-05-28 — 로그인 보안 / NextAuth host 신뢰 이슈 해결

### 사건
사용자가 `http://10.2.2.30:3000/sign-in` 으로 접근 → 로그인 버튼이 무반응 → 폼이 GET 으로 fallback 되어 URL 에 **`?email=...&password=testpass123`** 그대로 노출. 비밀번호가 브라우저 히스토리·서버 access log·proxy log 에 평문으로 남는 심각한 사고.

### 근본 원인 2개
1. **`AUTH_TRUST_HOST` 미설정**: NextAuth v5 는 비표준 host (IP, 원격, 프록시 뒤) 의 callback 을 기본 거부. `/api/auth/callback/credentials` 가 무응답 → `signIn()` 결과 이상 → 버튼이 죽은 것처럼 보임.
2. **`<form>` 기본 method 가 GET**: `onSubmit` 핸들러가 어떤 이유로든 실행되지 않으면 (hydration 실패, JS 오류, 디바이스 이슈) HTML 표준대로 GET submit 되어 모든 input value 가 query string 으로 노출됨. password input 도 예외 없음 — 이게 진짜 위험.

### 조치
- `.env` 에 `AUTH_TRUST_HOST=true`, `AUTH_URL="http://10.2.2.30:3000"` 추가
- `AUTH_SECRET` 을 약한 문자열에서 32바이트 base64 랜덤으로 교체
- [`src/app/(auth)/sign-in/page.tsx`](../src/app/(auth)/sign-in/page.tsx) 와 [`src/app/(auth)/sign-up/page.tsx`](../src/app/(auth)/sign-up/page.tsx) 의 `<form>` 에 `method="post"` 명시 → JS 죽어도 password 가 URL 로 새지 않음 (방어 심층화)
- `.env.example` 에 `AUTH_TRUST_HOST` 설명 추가

### 컨셉 영향
영향 없음. 인증 인프라만 수정. 매치 메커니즘은 그대로.

### 후속 권장
- 이미 노출된 `testpass123` 패스워드는 즉시 변경 (테스트 계정이라면 무시)
- 운영 배포 시 HTTPS 강제 + `AUTH_URL` 을 https 로 변경 필요

### 후속 진단 — 진짜 원인은 `allowedDevOrigins` 누락
첫 조치 후에도 로그인 무반응 지속. 서버 로그에서 `POST /sign-in 200` 관측 → `signIn()` 이 호출됐다면 `/api/auth/callback/credentials` 로 가야 하는데 페이지 자체로 POST 됨 → **클라이언트 hydration 자체가 실패**한 결정적 증거.

Next.js 16 부터는 IP / LAN 호스트 (`10.2.2.30:3000`) 에서 dev 서버에 접근하면 `next.config.ts` 의 `allowedDevOrigins` 에 명시하지 않은 origin 의 RSC payload / HMR 자원 요청을 차단한다. 클라이언트 컴포넌트 JS 가 로드되지 않아 onSubmit 핸들러가 붙지 않음 → 폼은 native POST 로 fallback → 페이지 URL 로 그냥 POST.

조치:
- [`next.config.ts`](../next.config.ts) 에 `allowedDevOrigins: ["10.2.2.30", "10.2.2.*", "localhost", "127.0.0.1"]` 추가
- 앞서 추가했던 `<form action="/sign-in">` / `<form action="/sign-up">` 제거 — fallback 시 페이지로 POST 가 가버려 "새로고침된 듯 보이지만 인증 실패" 라는 더 혼란스러운 UX 가 됨. `method="post"` 만 남겨도 password URL 노출 방지는 동일.
- dev 서버 재시작 필수 (next.config 변경은 hot reload 안 됨).

교훈: Next 16 의 `allowedDevOrigins` 는 단순한 dev 편의 옵션이 아니라 LAN 환경에서 **클라이언트 컴포넌트가 동작하기 위한 필수 조건**. 누락 시 "JS 가 죽은 것처럼" 보이는 매우 헷갈리는 증상이 나옴.

---

## 2026-05-28 — Week 1·2, 첫 vertical slice 완성

### 결정
- **어드민 권한**: env var `ADMIN_EMAILS` (콤마 구분 화이트리스트). DB 컬럼·마이그레이션 불필요. MVP 단계에서 충분, V2 에서 RBAC 도입 가능.
- **`/today` 의 활성 주제 정책**: "오늘 또는 가장 가까운 미래의 SCHEDULED/COLLECTING/REBUTTING/VOTING 주제 1개". 시간 정밀 진행은 스케줄러 도입 후 정교화.
- **입론 정책**: 50자 ~ 500자, 1인 1입론(당일), 60초 카운트다운(첫 입력 시점부터).
- **AI 톤 검수**: 사전 게이트. 거부 시 422 + 사유 반환. mock 모드에서는 휴리스틱 욕설 단어 차단.
- **에러 핸들링 일관화**: `HttpError(status, message)` + `errorResponse()` 헬퍼로 admin API 에러 응답 통일.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/authz.ts` | `isAdminEmail()`, `requireAdmin()`, `HttpError` |
| `src/lib/ai/moderation.ts` | `moderateContent(text)` — 사전 톤 게이트 |
| `src/lib/validations/topic.ts` | zod `createTopicSchema` |
| `src/lib/validations/submission.ts` | zod `submissionSchema` (50~500자) |
| `src/lib/topics.ts` | `getActiveTopic()` — 오늘의 주제 결정 로직 |
| `src/app/api/admin/topics/route.ts` | Topic CRUD (GET/POST) |
| `src/app/api/topics/[topicId]/submissions/route.ts` | 입론 제출 API |
| `src/app/admin/layout.tsx` | 어드민 가드 + 헤더 |
| `src/app/admin/topics/page.tsx` | 주제 목록 (server component) |
| `src/app/admin/topics/create-form.tsx` | 주제 등록 폼 (client) |
| `src/app/today/page.tsx` | "오늘의 주제" + 입론 분기 |
| `src/app/today/submission-form.tsx` | 60초 타이머 + 입론 폼 |
| `src/app/page.tsx` | 홈에 "오늘의 매치로" 진입 추가 |

### 종단간 스모크 테스트 (10개 시나리오 모두 통과)
- ✅ 로그인 / 세션 / 어드민 권한 확인
- ✅ 주제 목록 조회 / 등록
- ✅ `/today` 페이지 200
- ✅ 입론 제출 (정상) → 201
- ✅ 중복 입론 차단 → 409
- ✅ 50자 미만 validation → 400 (fieldErrors)
- ✅ 욕설 톤 검수 거부 → 422 + reason
- ✅ 비-어드민 사용자가 admin endpoint → 403

### Week 진행 상황
- ✅ Week 1: Next.js + Prisma + Postgres + User/Auth + Topic + Bot personas
- 🔄 Week 2 일부 시작: 입론 작성 + AI 톤 검수
- ⏸ Week 2 나머지: 매칭 엔진 + 봇 자동 투입 + 반박 작성 + AI 심판

### 다음 단계 (Week 2 본격)
1. **매칭 엔진** — 입론 제출자들 페어링, 부족분 봇 5종으로 채움
2. **봇 입론/반박 생성** — 매칭 시점에 봇들이 자동으로 입론 작성
3. **반박 작성 흐름** — 페어링 후 반대편에게 60초 반박 요청
4. **AI 심판 채점** — 논리/임팩트/톤 3지표 + JSON aiVerdict 저장

또는 우선순위 따라 **AI 심판 + 결과 카드** 부터 만들고 매칭은 수동으로 데모해도 됨.

---

## 2026-05-28 — Week 2, 매칭 엔진 + 봇 자동 투입

### 결정
- **매칭 알고리즘은 순수 함수** (`src/lib/matching.ts`): DB/LLM 없이 입력만으로 결정. 단위 스모크 (`scripts/test-matching.ts`) 로 비율 검증.
- **비율 강제 정책** (DEFAULT_MATCHING_CONFIG): `totalTarget=9`, `aiAiTarget=1`, `humanHumanMax=3`.
  - 인간이 부족하면 매치 수가 자동으로 줄어듦. 인간 0명이어도 절대 BOT_BOT 으로만 9매치 채우지 않음 (컨셉 보호).
- **봇 페르소나 배정**: round-robin + 시드 jitter. 같은 봇이 한 라운드에 여러 번 등장 가능 (실제 사용자 풀에선 자연스러움).
- **stance(찬/반) 미요구**: 사용자 입론 폼에 stance 입력란 없음. 봇은 50% 확률로 stance 선택. → 매칭은 stance와 무관, 컨셉(튜링 게임)은 stance와 무관.
- **봇 입론 병렬 생성**: `Promise.all` 로 슬롯 수만큼 동시 LLM 호출. mock 모드에서 100~300ms 내 완료.
- **멱등성 보장**: 같은 topic 에 이미 매치가 있으면 매칭 재실행 거부.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/matching.ts` | 순수 함수 `planMatches()` — 비율 강제 페어링 |
| `src/lib/bot-runner.ts` | `createBotOpeningSubmission()`, `createBotRebuttal()` |
| `src/lib/matching-runner.ts` | `runMatchingForTopic()` — DB+LLM 통합 실행 |
| `src/app/api/admin/topics/[topicId]/matchings/route.ts` | POST 매칭 트리거 |
| `src/app/admin/topics/[topicId]/page.tsx` | 주제 상세 (입론 + 매치 목록 + 정체 표시 — 어드민만) |
| `src/app/admin/topics/[topicId]/matching-trigger.tsx` | 매칭 시작 버튼 (확인 다이얼로그 포함) |
| `src/app/admin/topics/page.tsx` | 목록 → 상세 링크 추가 |
| `scripts/test-matching.ts` | 알고리즘 단위 스모크 (K=0,1,2,3,4,6,10) |

### 매칭 알고리즘 검증 (스모크 결과)
```
config: totalTarget=9, aiAiTarget=1, humanHumanMax=3
[인간 0명          ] total=1  HH=0  HB=0  BB=1
[인간 1명          ] total=2  HH=0  HB=1  BB=1
[인간 2명          ] total=2  HH=1  HB=0  BB=1
[인간 3명          ] total=3  HH=1  HB=1  BB=1
[인간 4명          ] total=3  HH=2  HB=0  BB=1
[인간 6명          ] total=4  HH=3  HB=0  BB=1   ← HH max 도달
[인간 10명         ] total=8  HH=3  HB=4  BB=1   ← HH max 초과분은 HB로
```
모든 케이스에서 비율 가이드라인 (HH≤3, BB≤1) 강제됨.

### 종단간 매칭 스모크 (mock AI)
- ✅ 2명 사용자 입론 → 매칭 트리거 → 1 HH + 1 BB (봇 입론 2개) = 2매치, 225ms
- ✅ 재실행 차단 (멱등성)
- ✅ 어드민 페이지에서 정체 표시 (`🤖 혁명가봇`, `👤 사용자`)
- ✅ TopicStatus: SCHEDULED → MATCHING → REBUTTING 자동 전환

### 발견한 이슈
- **인간 0명 매칭 정책**: 알고리즘은 BB 1매치를 만들지만, 실제 UI 트리거 시 `humanCount===0` 이면 버튼 disabled 처리. 향후 스케줄러에서도 동일 가드 필요.
- **봇 입론이 너무 비슷한 stance**: 봇별 stance 가 random 이라 한 매치에서 양쪽이 같은 stance 잡을 수 있음. 일단 무시 (튜링 게임이 핵심이지 토론 품질이 핵심 아님). V1.1 에서 매치 단위 stance 조정 검토.

### 사용자 손수 패치 (유지)
- `src/app/(auth)/sign-in.tsx`, `sign-up.tsx`: `<form method="post" action="...">` 명시 — JS 실패 시 password 가 URL query 노출되지 않도록 보안 강화
- `.env.example`: `AUTH_TRUST_HOST=true` 메모 추가 (IP/원격 host 접근 시 Auth.js v5 callback 거부 회피)
- `src/lib/ai/personas.ts`: modelKey 를 본인 가용 모델로 업데이트 (gpt-5-mini, gemini-2.5-flash, gpt-4.1-mini, gemini-2.0-flash). DB 동기화는 `pnpm db:seed` 재실행 필요.

### Week 2 진행률
- ✅ 매칭 엔진 + 봇 자동 투입
- ⏸ 반박 작성 흐름 (페어링된 매치 → 반대편 60초 반박)
- ⏸ AI 심판 채점 + 결과 카드
- ⏸ 시민 평가 + 정체 공개

---

## 2026-05-28 — Week 2, 반박 작성 흐름 (인간 + 봇 자동)

### 결정
- **봇 반박은 매칭 시점에 batch 생성**: 인간 입론 vs 봇 입론 페어에서 봇 측 반박이 즉시 채워짐. BB 매치는 양쪽 다 채워짐.
- **인간 반박은 별도 페이지 + 60초 폼**: `/match/[matchId]` 에 본인 입론 + 상대 입론(정체 숨김) + 반박 폼.
- **매치 상태 자동 전이**: 반박 0개 → PAIRED, 1개 → REBUTTING, 2개 → JUDGING. 매칭러너 끝부분 + 인간 반박 API 양쪽에서 일괄 처리.
- **정체 보호 컨셉 강화**: 매치 상세 페이지에서 상대 측 카드에 `🎭 정체 숨김` 라벨 + 매치 종료(`revealedAt`) 전엔 authorType/userId/personaName 클라이언트로 전달 금지 (RSC 서버 사용만).

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/matching-runner.ts` (확장) | Phase 5 봇 반박 batch + Phase 6 매치 상태 전이 |
| `src/lib/validations/rebuttal.ts` | zod `rebuttalSchema` (50~500자) |
| `src/app/api/matches/[matchId]/rebuttals/route.ts` | 인간 반박 제출 API |
| `src/app/match/[matchId]/page.tsx` | 매치 상세 (본인/상대/관전 모드 분기) |
| `src/app/match/[matchId]/rebuttal-form.tsx` | 60초 카운트다운 반박 폼 |
| `src/lib/topics.ts` (수정) | "진행 중 우선 → 가까운 SCHEDULED" 정책 |
| `src/app/today/page.tsx` (수정) | 매칭 완료 시 본인 매치로 안내 + 반박 상태 분기 |

### 핵심 정책 변경: `getActiveTopic()`
**문제**: 기존 정책은 `scheduledDate asc` → 시드 주제(과거)가 우선 노출되어 새 주제가 가려짐.
**수정**: 진행 중 (`COLLECTING/MATCHING/REBUTTING/VOTING`) 주제를 createdAt desc 로 최우선, 없으면 미래 SCHEDULED 중 가장 가까운 것.
**효과**: 매칭 시작된 주제가 종료될 때까지 `/today` 에 고정됨 → 사용자가 본인 매치를 안정적으로 찾을 수 있음.

### 종단간 반박 스모크 (mock AI)
- ✅ 2 사용자 입론 + 매칭 → `botRebuttalsCreated: 2` (BB 매치 양쪽 봇 반박 자동 생성)
- ✅ `/today` 가 진행 중 주제(반박 흐름 테스트 주제)를 정상 노출
- ✅ `/match/[id]` 반박 폼 페이지 200, 상대 입론은 `🎭 정체 숨김` 으로 노출
- ✅ 반박 제출 → `{ok:true, bothDone:false}` (HH 매치, 한쪽만 완료)
- ✅ 중복 반박 차단 → 409 (`이미 반박을 제출했습니다.`)
- ✅ 사용자2 반박 제출 → `{ok:true, bothDone:true}` → 매치 status = JUDGING 자동 전이
- ✅ 다른 사람 매치에 반박 시도 → 403 (`이 매치는 본인의 매치가 아닙니다.`)

### 발견한 이슈
- **이전 dev 서버 좀비 프로세스**: `pnpm dev` 종료 후에도 Next.js dev 서버가 PID 으로 살아있어 다음 실행이 포트 3000 점유 충돌. 해결: `taskkill /PID <pid> /F` 명시 호출 후 재시작. (Windows 한정 이슈, 향후 통합 스크립트 검토.)

### Week 2 진행률 (갱신)
- ✅ 매칭 엔진 + 봇 자동 투입
- ✅ 반박 작성 흐름 (인간 + 봇 자동)
- ⏸ AI 심판 채점 + 결과 카드
- ⏸ 시민 평가 + 정체 공개

---

## 2026-05-28 — Week 2, AI 심판 + 정체 공개 + 결과 카드

### 결정
- **AI 심판 모델**: `openai:gpt-4.1-mini` (사용자 보유 모델 중 안정성·비용 균형).
- **점수 가중치**: 컨셉 §4.⑤ 그대로 — 논리 40 + 임팩트 40 + 톤 20. 총점은 코드 계산 (모델이 계산하지 않음).
- **승자 결정**: |blue.total - red.total| < 0.5 → DRAW. 그 외 더 높은 쪽 승.
- **fire-and-forget 패턴**: 반박 API + 매칭러너에서 채점을 await 하지 않음. 사용자는 즉시 응답 받고, 채점은 백그라운드 (1~3초). 다음 페이지 로드 시 결과 확인.
- **매치 종료 정책**: AI 심판 직후 즉시 `revealedAt = now()` + `status = CLOSED`. 시민 평가는 V1.1 에서 별도 단계로 분리 (VOTING) — MVP 빠른 검증 우선.
- **전적 자동 업데이트**: 승/무/패 결과를 User.wins/losses, Bot.wins/losses 에 반영. DRAW 는 양쪽 모두 변동 없음.
- **OG 카드**: 1080×1080 (인스타·SNS 1:1 최적). `next/og` (= `@vercel/og`) 사용. Node runtime (Prisma 7 adapter 가 edge 비호환).

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/ai/judge.ts` | `judgeMatch()` — 매치 채점, JSON 응답 파싱, mock fallback, fallback verdict |
| `src/lib/judge-runner.ts` | `runJudgeForMatch()` — DB 통합 + status CLOSED 전이 + 전적 업데이트 |
| `src/app/api/matches/[matchId]/rebuttals/route.ts` (수정) | bothDone 시 fire-and-forget 심판 |
| `src/lib/matching-runner.ts` (수정) | BB 매치는 매칭 직후 즉시 채점 트리거 |
| `src/app/match/[matchId]/page.tsx` (확장) | CLOSED 뷰: VerdictBanner + 정체 공개 + 점수 카드 + 결과 카드 링크 |
| `src/app/api/og/match/[matchId]/route.tsx` | OG 결과 카드 (1080×1080 PNG) |

### Satori (next/og) 제약 사항 (배운 것)
**모든 다자식 div 에 `display: flex` 명시 필수.** 안 그러면 `Error: Expected <div> to have explicit "display: flex"` 로 500.
- 텍스트 fragment 가 2개 이상이어도 다자식 취급 (예: `{label}{maybe && ' — extra'}`)
- 단일 문자열 또는 단일 컴포넌트가 아니면 무조건 명시
- 가장 안전한 방식: **모든 div 에 `display: flex` 추가** (불필요해도 해 안 됨)

### 종단간 심판 스모크 (mock AI)
- ✅ 매칭 → HH 1 + BB 1 매치. BB 매치는 봇 양쪽 반박 즉시 생성됨 → fire-and-forget 심판 트리거
- ✅ 사용자1 반박 (HH 매치) → `bothDone:false`
- ✅ 사용자2 반박 → `bothDone:true` → fire-and-forget 심판 트리거 → 3초 후 매치 페이지에 "AI 심판 판정", "청 승", "정체 공개됨" 모두 노출
- ✅ OG 카드 응답 → HTTP 200, image/png, 1080×1080, 78KB
- ✅ 카드 시각 확인 — REBUT 헤더 / 주제 / 청·홍 정체 (👤 사용자) / 점수 (6.8 vs 5.2) / 청 승 / 오늘의 한 줄 인용 모두 정상

### 한 매치의 라이프사이클 완성 (현재 시점)
```
[어드민] 주제 등록
  → [사용자] 입론 (1인 1입론, AI 톤 검수)
    → [어드민] 매칭 트리거
      → 봇 입론 자동 생성 (병렬)
      → 매치 페어링 (HH/HB/BB 비율 강제)
      → 봇 반박 자동 생성 (병렬)
      → BB 매치 즉시 심판 (fire-and-forget)
    → [사용자] 본인 매치 → 60초 반박 (AI 톤 검수)
      → 양쪽 반박 완료 → 자동 심판 (fire-and-forget)
    → 정체 공개 + CLOSED + 전적 갱신
    → 결과 카드 OG 이미지 (SNS 직배포 가능)
```

### Week 2 진행률 (최종)
- ✅ 매칭 엔진 + 봇 자동 투입
- ✅ 반박 작성 흐름 (인간 + 봇 자동)
- ✅ AI 심판 채점 + 결과 카드
- ⏸ 시민 평가 (튜링 추측 포함) + 군중 vs AI 의견 불일치

### MVP 핵심 약속 ([`00_CONCEPT.md`](./00_CONCEPT.md) §7) 달성도
- ✅ 정체 숨김 + 매치 후 공개 (튜링 아레나) — 작동
- ✅ 60초 텍스트 포맷 — 작동
- ⏸ 매일 밤 8시 단일 드롭 — 스케줄러 미구현 (어드민 수동 트리거)
- ⏸ 이중 평가 (AI + 시민) — AI 완료, 시민 미구현
- ⏸ 복수전 시스템 — 미구현
- ⏸ 결과 카드 SNS 공유 — 카드 완성, 트위터 공유 버튼 미구현

### 다음 단계 후보
1. **시민 평가 + 정체 추측** — 컨셉 §5 의 두 번째 정체성 (심판 정확도 랭킹)
2. **공개 매치 갤러리** — `/match/recent` 등으로 종료된 매치 둘러보기 (관전자 풀 형성)
3. **복수전 시스템** — RematchRequest 활용, 새벽 2시 리텐션 엔진
4. **매일 20:00 스케줄러** — node-cron 으로 자동 진행
5. **SNS 공유 버튼** — 매치 페이지에 트위터·인스타 공유 링크

---

## 2026-05-28 — Week 2, 시민 투표 + 정체 추측 + 공개 갤러리

### 결정
- **VOTING 단계 도입**: AI 채점 직후 즉시 CLOSED 가 아니라 VOTING 으로 전이 (정체 숨김 유지). 어드민이 매치 종료 트리거 → CLOSED + revealedAt.
  - **이유**: 정체 공개 전에 시민 평가를 받아야 편향 없는 평가 가능 + 컨셉의 "AI vs 시민 의견 불일치" 가 자연 발생.
- **시청 시간 검증**: 50초 미만 시 422. 어뷰징 가드.
- **본인 매치 투표 차단**: 이해충돌 방지 (403).
- **정체 추측은 옵션**: 누락하면 통계 제외 (전체 통계 왜곡 방지). 추측하면 정답 수만큼 judgeCorrect/judgeTotal 증가.
- **결과 카드는 V1**: AI 결과만 표시. 시민 결과까지 통합 카드는 V1.1.

### 핵심 흐름 변경
**Before** (이전): 양쪽 반박 완료 → JUDGING → AI 채점 → CLOSED (즉시 정체 공개)
**After** (현재):
```
양쪽 반박 완료 → JUDGING
  → AI 채점 (fire-and-forget) → VOTING (정체 숨김 유지)
    → 시민 투표 + 정체 추측
      → 어드민 close 트리거
        → 표 집계 + revealedAt + CLOSED + 전적 갱신 + judgeAccuracy 갱신
```

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/judge-runner.ts` (수정) | status = VOTING (not CLOSED). 전적/judgeAccuracy 갱신 제거 (close 시점으로 이동) |
| `src/lib/close-runner.ts` | `runCloseForMatch()` — 표 집계 + 전적 + 정체 추측 정확도 갱신 |
| `src/lib/validations/vote.ts` | zod `voteSchema` + `MIN_WATCH_MS=50_000` |
| `src/app/api/matches/[matchId]/votes/route.ts` | 시민 투표 API (시청 검증, 본인 차단, 중복 차단) |
| `src/app/api/admin/matches/[matchId]/close/route.ts` | 어드민 종료 트리거 |
| `src/app/match/[matchId]/vote-form.tsx` | 시청 카운트다운 + 청/홍 + 정체 추측 + 한 마디 |
| `src/app/match/[matchId]/page.tsx` (확장) | VOTING/CLOSED 분기, AI vs 시민 dual banner, 불일치 태그 |
| `src/app/admin/topics/[topicId]/match-close-button.tsx` | VOTING 매치 종료 트리거 (어드민) |
| `src/app/feed/page.tsx` | 공개 갤러리 — 종료된 매치 카드 목록 (비로그인 접근 가능) |
| `src/app/page.tsx` (수정) | 홈에 `/feed` 진입 링크 |

### React 19 lint 트러블슈팅
- `useRef(Date.now())` → `react-hooks/purity` 에러 ("Cannot call impure function during render")
- 해법: `useRef<number>(0)` 으로 초기화 후 `useEffect` 안에서 `startedAt.current = Date.now()` 설정
- 교훈: React 19 에서 render 중 impure 호출 (Date.now, Math.random, performance.now 등) 금지. useEffect 안으로 옮길 것.

### 종단간 투표 스모크 (mock AI)
- ✅ 매칭 → 반박 완료 → AI 채점 → status = VOTING (정체 공개 안 됨)
- ✅ 제3자(voter1) 투표 (시청 50초 미만) → 422 (`최소 50초 이상...`)
- ✅ voter1 정상 투표 (시청 60초) → 201
- ✅ voter1 중복 투표 → 409 (`이미 투표했습니다.`)
- ✅ 본인 매치 투표 시도 → 403 (`본인이 참여한 매치는 평가할 수 없습니다.`)
- ✅ 어드민 매치 종료 → `blueVoteCount:1, redVoteCount:0, judgesGraded:1` → CLOSED + revealedAt
- ✅ `/feed` → HTTP 200, 매치 카드 (정체·점수·논란 태그) 모두 노출
- ✅ `/match/[id]` CLOSED → AI 심판 + 시민 평가 dual banner, "AI vs 시민 의견 불일치 — 오늘의 논란 매치" 라벨

### Week 2 진행률 (최종)
- ✅ 매칭 엔진 + 봇 자동 투입
- ✅ 반박 작성 흐름 (인간 + 봇 자동)
- ✅ AI 심판 채점 + 결과 카드
- ✅ 시민 평가 + 정체 추측 + 공개 갤러리 + 종료 트리거

### MVP 핵심 약속 달성도 (재집계)
- ✅ 정체 숨김 + 매치 후 공개 (튜링 아레나)
- ✅ 60초 텍스트 포맷
- ⏸ 매일 밤 8시 단일 드롭 (스케줄러 미구현 — 어드민 수동)
- ✅ 이중 평가 (AI + 시민) — 작동, 불일치 자동 태그
- ⏸ 복수전 시스템 (미구현)
- ⏸ 결과 카드 시민 결과 통합 (V1.1)
- ⏸ SNS 공유 버튼 (미구현)

### 다음 단계 후보
1. **복수전** — RematchRequest 활용. 패자 알림 + 다음날 도전장. 컨셉 §4.⑥
2. **스케줄러** — node-cron 매일 20:00 자동 진행
3. **결과 카드 v2** — 시민 결과 + 불일치 % 까지 카드에 통합
4. **SNS 공유** — 트위터/카카오 공유 버튼 + OG 메타 태그
5. **심판 정체성 랭킹** — `/leaderboard/judges` 등 정체 추측 정확도 TOP

---

## 2026-05-28 — Week 2, 복수전 시스템 (RematchRequest 활용)

### 결정
- **도전 가능 조건**: 매치 CLOSED + 본인이 패자 또는 무승부. 이긴 사람은 도전 불가 ("진 사람이 복수해야지" 문구).
- **봇 도전**: targetUserId=null + originMatch 의 상대측 botId 동적 조회. 다음 라운드에서 같은 페르소나봇으로 새 입론 생성 후 페어링.
- **인간 도전**: targetUserId=상대 userId. 다음 라운드에서 상대도 입론하면 페어링, 안 하면 다음 라운드 대기 (`fulfilledAt=null` 유지).
- **중복 차단**: 스키마에 unique 제약 없음 (마이그레이션 회피) → API 레이어에서 사전 조회.
- **매칭 통합 (가장 어려운 부분)**: 매칭러너에 Phase 1.5 `resolveRematches()` 추가. 일반 페어링 전에 도전 우선 처리하고, 사용된 인간 입론은 일반 풀에서 제외.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/app/api/matches/[matchId]/rematch/route.ts` | 도전장 보내기 API (CLOSED + 패자/무승부 검증) |
| `src/app/match/[matchId]/rematch-button.tsx` | 매치 페이지의 🥊 복수전 신청 버튼 (이미 보냈는지 표시) |
| `src/app/match/[matchId]/page.tsx` (수정) | CLOSED + canRematch 조건에서 버튼 노출 |
| `src/lib/matching-runner.ts` (확장) | `resolveRematches()` Phase 1.5, 봇/인간 도전 모두 자동 페어링, `rematchesFulfilled` 통계 |
| `src/app/today/page.tsx` (수정) | 받은 도전 수 표시 — "🥊 받은 도전 N건. 입론하면 우선 매칭" |

### 종단간 복수전 스모크 (mock AI)
- Round 1 setup: tester01 단독 입론 → 매칭 → tester01 vs 검사봇 (HB) + 봇 1 vs 봇 1 (BB)
- ✅ Round 1 매치 CLOSED → tester01 결과 DRAW
- ✅ tester01 → 검사봇에 도전장 → `{rematch:{id}, opponentType:"BOT"}` 201
- Round 2 setup: tester01 만 단독 입론
- ✅ Round 2 매칭 결과: **`rematchesFulfilled: 1`**
- ✅ Round 2 매치 검증: tester01 vs **검사봇** (Round 1 의 같은 봇이 우선 페어링됨)
- ✅ Round 1 RematchRequest 의 `fulfilledAt` 자동 채워짐 (재매칭 안 됨)

### 발견한 이슈
- **Topic 자동 상태 전이 부재**: 매치들이 모두 CLOSED 되어도 Topic.status 가 REBUTTING 으로 남음 → `getActiveTopic()` 이 이 주제를 계속 active 로 봐서 새 주제로 못 넘어감.
  - 임시: 어드민이 수동으로 topic CLOSED 전환 (현재는 DB 직접 또는 별도 API 필요).
  - 정식: 다음 단계 (스케줄러 또는 어드민 topic close API) 에서 해결.
- **인간-인간 도전의 fulfillment 조건**: 도전 상대가 다음 라운드에 입론하지 않으면 영구 보류 (`fulfilledAt=null`). 합리적이지만 사용자에게 가시화 필요 (대기 중 도전 N건 등). V1.1.

### Week 2 진행률 (최종)
- ✅ 매칭 엔진 + 봇 자동 투입
- ✅ 반박 작성 흐름 (인간 + 봇 자동)
- ✅ AI 심판 채점 + 결과 카드
- ✅ 시민 평가 + 정체 추측 + 공개 갤러리 + 종료 트리거
- ✅ 복수전 시스템

### MVP 핵심 약속 달성도 (최종)
- ✅ 정체 숨김 + 매치 후 공개 (튜링 아레나)
- ✅ 60초 텍스트 포맷
- ✅ 이중 평가 (AI + 시민) + 불일치 자동 태그
- ✅ 정체 추측 = 심판 정체성 (judgeCorrect/judgeTotal)
- ✅ **복수전 시스템 (새벽 2시에 앱 켜는 이유)**
- ⏸ 매일 밤 8시 단일 드롭 (스케줄러)
- ⏸ 결과 카드 시민 결과 통합 (V1.1)
- ⏸ SNS 공유 버튼 (V1.1)
- ⏸ Topic 자동 상태 전이 (스케줄러 도입 시 함께)

### 다음 단계 후보
1. **결과 카드 v2 + SNS 공유** — 시민 결과 통합 + 트위터/카카오 공유 버튼. 바이럴 직결.
2. **심판 정체성 랭킹** — `/leaderboard/judges` 정체 추측 정확도 TOP. 두 번째 정체성 가시화.
3. **매일 20:00 스케줄러** — node-cron, topic 상태 자동 전이까지 한 번에.
4. **어드민 운영 도구 강화** — Topic CLOSE 버튼, 매치 강제 종료, 봇 prompt 편집.

---

## 2026-05-28 — Week 2.5, 결과 카드 v2 + SNS 공유

### 결정
- **카드 v2 컨셉**: AI 결과 + 시민 결과를 나란히 표시. 불일치 시 `🔥 AI vs 시민 의견 불일치 — 논란` 노란 배지, 만장일치 시 `⚡ 만장일치 KO` 초록 배지. 자동.
- **메타데이터 정책**: 진행 중인 매치(VOTING 이하)는 OG 이미지 노출 안 함 (정체 보호). CLOSED 만 OG 카드 + Twitter `summary_large_image`.
- **SNS 공유**: 트위터 + 링크 복사 + 카드 직접 보기. 카카오는 SDK 필요해서 V1.1.
- **공유 텍스트 자동 생성**: AI vs 시민 불일치면 "🔥 AI vs 시민 의견 불일치!" / DRAW면 "박빙 매치" / 일반 승부면 "{측} KO" + oneLiner.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/app/api/og/match/[matchId]/route.tsx` (재작성) | OG 카드 v2: AI + 시민 dual + 배지 |
| `src/app/match/[matchId]/page.tsx` (수정) | `generateMetadata()` 추가, OG/Twitter 메타태그, ShareButtons 통합 |
| `src/app/match/[matchId]/share-buttons.tsx` | 트위터 인텐트 + 링크 복사 + 카드 직접 보기 |
| `src/app/match/[matchId]/page.tsx` (수정) | `buildShareText()` 헬퍼 — 불일치/DRAW/일반 분기 |

### 종단간 검증
- ✅ OG 카드 v2 HTTP 200, 1080×1080 PNG (64KB)
- ✅ 매치 페이지 `<meta property="og:title|description|image|type">` 자동 생성
- ✅ Twitter `summary_large_image` 카드 메타태그 생성
- ✅ 진행 중 매치는 OG 이미지 메타 미포함 (정체 보호)
- ✅ 카드 시각: REBUT 헤더 + 주제 + 코너 카드 + AI 결과 + 시민 결과 + 한 줄 인용 (이 매치는 표 없어 "표 없음" 표시)
- ⏸ 표 있는 매치에서 "🔥 논란" / "⚡ 만장일치 KO" 배지 시각은 수동 확인 (mock 시드로는 voter 없음. 다음 데모 시 검증)

### MVP 핵심 약속 달성도 (재집계)
- ✅ 정체 숨김 + 매치 후 공개
- ✅ 60초 텍스트 포맷
- ✅ 이중 평가 + 불일치 자동 태그
- ✅ 정체 추측 = 심판 정체성
- ✅ 복수전 시스템
- ✅ **결과 카드 (AI + 시민 통합) + SNS 공유 + OG 메타**
- ⏸ 매일 밤 8시 단일 드롭 (스케줄러)
- ⏸ Topic 자동 상태 전이

### 남은 핵심 미구현
컨셉(`00_CONCEPT.md`) 대비 큰 구멍 1개만 남음:
- **스케줄러 + Topic 상태 자동 전이**: 어드민 수동 운영 대신 자동화.

이 외 작업은 **운영 안정성** / **편의** / **V1.1** 으로 분류 가능:
- 심판 정체성 랭킹
- 어드민 운영 도구 강화 (Topic close 버튼)
- 카카오 공유
- 모바일 UX 다듬기

### 다음 단계 후보
1. **매일 20:00 스케줄러** — node-cron + 자동 Topic 전이 (운영 자동화)
2. **심판 정체성 랭킹** — 두 번째 정체성 가시화 (재방문 동기 강화)
3. **소프트 런칭 준비** — 환경 변수 정리, README 작성, 배포 검토
4. **모바일 UX 검증** — 실제 브라우저에서 동작 점검

---

## 2026-05-28 — Week 2.6, 심판 정체성 랭킹 + 프로필 + 글로벌 네비

### 결정
- **두 가지 정체성 가시화**: 파이터 (전적) + 심판 (정체 식별 정확도). 한 리더보드에 두 섹션.
- **랭킹 최소 임계값**: 파이터 1매치+, 심판 3표+. 표본 노이즈 차단.
- **랭킹 정렬**: 1순위 승률/정확도 ↓, 2순위 절대 수치 ↓.
- **/me 는 단순 리다이렉트**: `/u/[nickname]` 로 통일된 프로필 페이지 사용.
- **GlobalNav 전역 적용**: layout.tsx 에서 항상 표시. (auth) 와 admin 자체 헤더의 REBUT 로고는 중복이라 제거.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/components/global-nav.tsx` | 전역 nav (홈/오늘/피드/랭킹 + 로그인 상태) |
| `src/app/layout.tsx` (수정) | GlobalNav 마운트 |
| `src/app/(auth)/layout.tsx` (수정) | 중복 REBUT 로고 제거 |
| `src/app/admin/layout.tsx` (수정) | 중복 헤더 축소 (/admin 표시만) |
| `src/app/u/[nickname]/page.tsx` | 프로필 (전적 + 튜링 직감 정확도 + 최근 출전) |
| `src/app/me/page.tsx` | 본인 닉네임으로 리다이렉트 |
| `src/app/leaderboard/page.tsx` | 파이터 TOP + 심판 TOP |

### 종단간 검증
- ✅ `/` 홈 + GlobalNav 모든 항목 노출
- ✅ `/leaderboard` — 파이터 (tester01, e2etester), 심판 (3표 미만으로 비어있음, "아직" 안내 정상)
- ✅ `/u/tester01` — 전적·튜링 직감·최근 출전 (승/패/무) 모두 표시
- ✅ `/me` 비로그인 → `/sign-in?callbackUrl=/me`
- ✅ `/me` 로그인 → 307 → `/u/tester01`
- ✅ 어드민 페이지에서 글로벌 + 어드민 nav 둘 다 표시 (수직 중복 없음)

### MVP "운영 가능한 상태" 도달
컨셉 헌법 §4 의 6대 메커니즘 + 컨셉 §5 의 두 가지 정체성 모두 작동 + 운영자 어드민 도구 + 결과 카드 SNS 공유 자산까지 완비. 남은 큰 구멍은 **자동 스케줄러** 하나뿐.

### 다음 단계 후보 (소프트 런칭 직전)
1. **매일 20:00 스케줄러 + Topic 자동 전이** — 운영자 부담 제거
2. **소프트 런칭 준비** — README, 배포 검토, 시드 콘텐츠 준비
3. **모바일 UX 검증** — 실제 브라우저에서 점검 후 다듬기
4. **시민 평가가 있는 매치를 자연스럽게 만드는 시드 데이터** — 카드 v2 의 "🔥 논란" / "⚡ 만장일치 KO" 배지 시각 검증용

---

## 2026-05-28 — Week 2.7, 데일리 스케줄러

### 결정
- **두 잡**: `startDay()` 매일 20:00 KST, `closeDay()` 매일 22:00 KST.
- **TZ 고정**: `Asia/Seoul` (node-cron `timezone` 옵션). 서버 timezone 무관.
- **startDay 정책**: 가장 가까운 SCHEDULED 주제 중 **인간 입론이 있는 첫 주제** 매칭. 인간 0명 주제는 skip (운영자가 별도 정리 전까지 cron 막지 않음).
- **closeDay 정책**: 모든 VOTING 매치 → CLOSED + 정체 공개 + 전적/judgeAccuracy 갱신. 그 매치의 Topic 도 모두 CLOSED 가 되면 Topic 자동 close.
- **Next.js 시작 hook**: `src/instrumentation.ts` 에서 cron 등록. `ENABLE_CRON=true` 환경변수로 gate.
- **외부 cron 호환**: `/api/cron/{start-day,close-day}` GET/POST. 인증: `x-cron-secret` 헤더 (CRON_SECRET) 또는 어드민 세션.
- **Vercel 배포 시**: `ENABLE_CRON=false` + `vercel.json` 에 Vercel Cron 설정 + `CRON_SECRET` 헤더 사용 권장.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/scheduler.ts` | `startDay()`, `closeDay()` 순수 함수. fallback 정책 포함. |
| `src/instrumentation.ts` | Next.js 시작 hook. cron 등록 (ENABLE_CRON 가드) |
| `src/app/api/cron/start-day/route.ts` | 외부 cron / 수동 트리거 endpoint (CRON_SECRET or admin) |
| `src/app/api/cron/close-day/route.ts` | 동일 |
| `.env.example` (수정) | `ENABLE_CRON`, `CRON_SECRET` 추가 |
| `package.json` | `node-cron@^4.2.1`, `@types/node-cron@^3.0.11` 추가 |

### 종단간 스모크 (수동 트리거)
- ✅ 비인증 호출 → 401
- ✅ 어드민 세션 호출 → 동작
- ✅ `startDay()` — 인간 0명 시드 주제 skip → 인간 1명 주제로 fallback → 매칭 실행
- ✅ `closeDay()` — 3매치 close, 2 topic close, failures 0
- ✅ `instrumentation.ts` — Next.js 시작 시 호출 확인 ("scheduler ENABLE_CRON !== true — 비활성" 로그)

### 다음 운영 단계
- **개발 모드 자동 cron 활성화**: `.env` 에 `ENABLE_CRON=true` 추가 → 매일 20:00/22:00 KST 자동 실행
- **프로덕션 배포** (Vercel 권장): `vercel.json` 에 cron 등록 + `CRON_SECRET` 환경변수 + `ENABLE_CRON=false` (Vercel Cron 사용)
- **자체 호스팅**: `ENABLE_CRON=true` 로 두면 Next.js 가 직접 처리. 단, 인스턴스 여러 개면 중복 실행 (lock 필요).

### MVP 컨셉 메커니즘 (CONCEPT §4) 100% 달성
- ✅ ① 모든 정체가 숨겨진다 (매치 종료 시 일괄 공개)
- ✅ ② 매치 비율 통제 (AI:AI 1~2, AI:H 4~5, H:H 2~3)
- ✅ ③ 60초 한 방 텍스트 포맷
- ✅ ④ **매일 밤 8시 글로벌 단일 드롭 (자동 스케줄러)**
- ✅ ⑤ 이중 평가 (AI + 시민, 불일치 자동 태그)
- ✅ ⑥ 복수전 시스템

### 두 가지 정체성 (CONCEPT §5) 100% 달성
- ✅ 파이터 (전적·랭킹·프로필)
- ✅ 심판 (정체 식별 정확도·랭킹·프로필)

### 바이럴 자산
- ✅ 결과 카드 v2 (1080×1080, AI vs 시민 dual, 논란/만장일치 배지)
- ✅ OpenGraph + Twitter Card 메타
- ✅ 공유 버튼 (트위터 인텐트 + 링크 복사)

### 운영 도구
- ✅ 어드민 페이지 (주제 등록·목록·상세·매칭 트리거·매치 종료)
- ✅ 데일리 cron (자동 모드 / 수동 endpoint 모두)

### MVP V1 사실상 완료. 남은 건 폴리시:
1. **소프트 런칭 준비** — README, 배포 검토, 시드 콘텐츠
2. **모바일 UX 검증** — 실제 브라우저 테스트
3. **시각 검증** — 시민 표 있는 매치로 카드 v2 의 "🔥 논란" / "⚡ 만장일치 KO" 배지 확인

---

## 2026-05-28 — Week 2.8, 빈 화면 문제 해결 (시드 콘텐츠 + 홈 재설계)

### 사용자 피드백
> "지금 화면은 황량한 모래사막에 접속자 한 명 없는 죽어있는 느낌"

진단: **컨셉 위반**. CONCEPT.md 의 "튜링 아레나" / "Show Me The Money 톤" / "매일 20시 단일 드롭" 이 UI 에서 전혀 안 느껴짐. 빈 데이터 + 미니멀 SaaS 톤 + 사회적 증거 없음 + 시간 압박 가시화 부재.

### 결정
- **시드 콘텐츠 풀로 빈 화면 해결**: 가짜 사용자 30명 + 주제 9개 + 매치 ~20개. 정적 텍스트 풀 (입론·반박·한 줄·요약) 에서 라운드로빈으로 매치 조립. 토큰 비용 0. 멱등 시드.
- **홈 페이지 전면 재설계**: 가입 버튼 위주 → **활기 가시화** 4섹션:
  - 히어로: "인간인가, AI인가" 대형 헤딩 + 다음 매치 카운트다운 + LIVE 배지 + 그라데이션 배경 (청·홍)
  - 오늘의 한 줄: 최근 매치 oneLiner 대형 인용
  - 방금 끝난 매치: 3-column 카드 (정체 + 점수 + 시민 표 + 논란 배지)
  - 누적 라이브 통계: 매치 / 시민 / 평가 / 평균 정체 식별률
- **재방문 동기 가시화**: 카운트다운 상시 표시. LIVE 배지의 펄스 애니메이션 (`animate-ping`).
- **시드 매치 timestamp 정책**: 일(day) 단위가 아니라 **시간(hour) 단위** — 0.5h, 4.5h, 8.5h ... 30시간 전. 기존 테스트 매치들에 묻히지 않고 상단 노출.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `prisma/seed-demo.ts` | 데모 시드 (30 사용자 + 9 주제 + ~20 매치 + 표 + 정체 추측). 정적 텍스트 풀 |
| `package.json` (수정) | `db:seed:demo` 스크립트 추가 |
| `src/lib/time.ts` | `nextDailyDropIso()` — server/client 공용 (Client 분리 위해 별도 모듈) |
| `src/components/countdown.tsx` | 라이브 카운트다운 (D:H:M:S, 자동 갱신) |
| `src/components/live-badge.tsx` | 펄스 애니메이션 LIVE 배지 (rose/amber/emerald) |
| `src/app/page.tsx` (전면 재작성) | 히어로 + 한 줄 + 매치 카드 그리드 + 통계 + 진행 중 안내 |

### React Server Component 트랩
- `nextDailyDropIso()` 가 `"use client"` 파일에 있을 때 server 페이지에서 import → 런타임 에러:
  > Attempted to call nextDailyDropIso() from the server but ... is on the client.
- 해결: 함수를 `src/lib/time.ts` (no "use client") 로 옮기고 `Countdown` 컴포넌트만 client 유지.

### 종단간 시각 검증 (curl)
- ✅ `/` HTTP 200, 43KB. "인간인가/AI인가/LIVE/오늘의 한 줄/방금 끝난 매치/누적 매치/혁명가봇/검사봇" 모두 노출
- ✅ 누적 매치 33, 등록 시민 34, 시민 평가 271
- ✅ `/feed` 24개 매치, 시드 주제 7종 (탕수육·민초·결혼식 등) 모두 노출
- ✅ `/leaderboard` 파이터/심판 각 5명+ (가짜 사용자 닉네임)
- ✅ 시드 매치가 최근 (hour 단위) 라 home 상단에 잘 등장

### 운영 메모
- `pnpm db:seed:demo` 멱등 — 중복 닉네임/주제는 skip
- 가짜 사용자 비밀번호: `seedpass123` (수동 로그인 가능, 데모용)
- 가짜 이메일 도메인: `@rebut.seed`
- 라이브 환경 전엔 가짜 사용자 정리 필요 (또는 다른 환경 분리)

### 컨셉 정렬 회복 (CONCEPT 일치도 재집계)
- ✅ "튜링 아레나" 톤 — 청·홍 그라데이션, LIVE 배지, 카운트다운
- ✅ "매일 20시 단일 드롭" 가시화 — 헤로에 카운트다운
- ✅ "정체 숨김 + 공개" 사회적 증거 — 카드의 정체 노출
- ✅ "AI vs 시민 불일치 → 논란 콘텐츠" — 카드에 🔥 논란 배지
- ✅ "오늘의 한 줄" 컨셉 — 헤로 다음 섹션

### 다음 단계 후보
1. **잔 모션 강화** — 매치 카드 hover lift, 점수 카운트업, 청·홍 글로우
2. **타이포 / 폰트 위계 더** — 점수 모노스페이스, 헤딩 더 굵게
3. **모바일 직접 점검** (실제 모바일 브라우저)
4. **소프트 런칭 준비** (README, 배포)

---

## 2026-05-28 — Week 2.9, 닉네임 노출 + mock 흔적 제거

### 사용자 피드백
1. "방금 끝난 매치에는 닉네임이 안 나오고 그냥 사용자라고만 나오네"
2. "mock:gpt-4 이런 텍스트들이 보이는데 mock 데이터인지 모르게 좀 해줘"

### 진단
1. **닉네임 미노출은 컨셉 위반**: CLOSED 매치는 정체 공개 필수 (CONCEPT §4.①). USER 측이 "👤 사용자" 익명 처리되어 박제·복수전·사회적 증거 모두 무력화.
2. **mock 흔적 노출**: `mock.ts` 의 응답 prefix `[mock:${model}]`, `judge.ts` 의 fallback summary `[mock] 박빙`, `moderation.ts` 의 거부 사유 `[mock] 욕설 감지` — 모두 사용자에게 보였음. 데모용 시각도 제품처럼 보여야 함.

### 결정
- **Schema 변경**: `Submission.user` 관계 추가 (이전에 "정체 추론 부담"으로 의도적 회피했던 부분). 정체 공개 시 join 가능 + 마이그레이션 `add_submission_user_relation`.
- **`identityLabel` 공통 헬퍼**: `src/lib/identity.ts` — `IdentitySide` 타입 + `identityLabel()` + Prisma include 헬퍼 `SIDE_INCLUDE`. 모든 페이지에서 같은 라벨 (`👤 닉네임` / `🤖 페르소나명`).
- **mock 흔적 제거**:
  - `mock.ts`: 응답 텍스트의 `[mock:${model}]` prefix 제거. 봇 응답으로 보임.
  - `judge.ts`: fallback summary 를 일반 문구로. `modelKey` 도 실 모델명 사용 (mock 임을 노출 안 함).
  - `moderation.ts`: mock 거부 사유 일반화 ("욕설/혐오 표현이 감지됐습니다.").
- **옛 mock 데이터 정리**: DB 에서 `content LIKE '[mock:...'` 인 submission 의 부모 topic 까지 cascade 삭제 (mock 흔적이 박혀있는 옛 테스트 매치들 모두 정리).

### 적용 페이지 (6곳)
| 위치 | 변경 |
|---|---|
| `src/app/page.tsx` | 홈 "방금 끝난 매치" 카드 — `identityLabel` 통일, `pickHeroOneLiner` 도 활용 |
| `src/app/feed/page.tsx` | 갤러리 카드 |
| `src/app/match/[matchId]/page.tsx` | 정체 공개 시 측 라벨 (`isRevealed` 가드 유지) |
| `src/app/admin/topics/[topicId]/page.tsx` | 매치 목록 SideTag + 입론 목록 |
| `src/app/u/[nickname]/page.tsx` | 프로필의 "최근 출전" 상대 라벨 |
| `src/app/api/og/match/[matchId]/route.tsx` | OG 결과 카드 (1080×1080 PNG) |

### 종단간 시각 검증
- ✅ 홈/피드/매치/프로필/어드민 모든 페이지에서 `👤 팩트포메이션` / `🤖 검사봇` 등 닉네임·페르소나명 정상 노출
- ✅ mock 흔적 0건 (`grep '\[mock' /tmp/home.html` → 0)
- ✅ OG 카드 시각: "🤖 검사봇 vs 👤 팩트포메이션" + "🔥 AI vs 시민 의견 불일치 — 논란" 배지 + 17표 분포 + 오늘의 한 줄

### 컨셉 정렬 회복
- ✅ CONCEPT §4.① "모든 정체가 숨겨진다 → 매치 종료 후 일괄 공개" — 닉네임까지 완전 공개
- ✅ CONCEPT §10 "쇼로 보임" — mock 흔적 사라져 제품처럼 보임
- ✅ 복수전 동기 강화 — 진 사람의 닉네임이 박제됨

### 발견한 부수 효과
- DB 의 옛 테스트 매치 (`복수전 라운드 1/2`, `투표 흐름 테스트`, `심판 흐름 테스트` 등 7개 주제 × 14 매치) 가 정리되어 홈/피드가 시드 데모 매치 (탕수육·민초·결혼식 등) 위주로 노출.
- Dev 서버는 Prisma client schema 변경 후 재시작 필요 (HMR 미감지) — 다음 schema 변경 시 메모.

---

## 2026-05-28 — Week 2.10, "매일 1주제" 컨셉 정렬 (시드+UI+가드 동시)

### 사용자 피드백
> "방금 끝난 매치의 토론 제목들이 모두 다른데, 8시에 토론 아레나가 열릴 때 토론 주제는 각각 따로따로 주어지는 거야?"

### 진단
**CONCEPT §4.④ 위반**: "매일 밤 8시 글로벌 단일 드롭" 이 코드·시드·UI 어디서도 강제·시각화되지 않았음.
- 시드 데이터: 9개 주제 × 2~3매치씩 (다양성 보여주려고 했지만 컨셉 깨짐)
- 홈 UI: 매치 단위 카드 나열 → 매번 다른 주제 노출 → "하루 1주제" 인지 불명
- 코드: 어드민이 같은 날 SCHEDULED 주제 여러 개 만들 수 있었음

### 결정 — 3단 동시 수정
**A. 시드 데이터 재구성** (CONCEPT 충실):
- 7일치 = 매일 1주제 × 5~9 매치 (총 51 CLOSED 매치)
- 오늘 1주제 VOTING (3매치 + 시민 표 채움)
- 내일 1주제 SCHEDULED (매치 없음, 입론 수집 전)
- 매치 분포: HH 30% / HB 50% / BB 20% (CONCEPT §4.②)
- 시민 표 분포: 30% 논란 / 30% 만장일치 / 40% 박빙 (배지 시각화)
- 총 54매치, 시민 표 ~800개

**B. 홈 UI 재설계 — 주제 카드**:
- 기존: 매치 카드 6개 그리드 (매번 다른 주제)
- 신규: **주제 카드 2-그리드** + 카드 안에 그날 매치 요약
  ```
  [날짜]   [상태]
  주제 제목 (큰 폰트)
  | 매치 N | 시민 표 N | 청 N / 홍 N (색 강조) |
  "대표 oneLiner" — 작성자
  🔥 논란 N건 (배지)
  ```
- 섹션 구조: 헤로 → 오늘의 한 줄 → **지금 평가 중 (LIVE)** → **최근 종료** → 통계 → 다음 매치 예약

**C. 공개 주제 상세 페이지 신설** `/topic/[id]`:
- 주제 헤더 + 매치 통계 (총 매치 / 청 승 홍 승 / 표 / 논란) + 매치 목록
- 매치 카드는 정체 (혹은 진행 중이면 "🎭 정체 숨김") + 결과 + oneLiner
- 홈 주제 카드 → /topic/[id] 진입 → 그 날 매치 9개 다 보임

**D. 어드민 가드** (코드 레벨 컨셉 강제):
- `POST /api/admin/topics` 에서 **같은 날 (KST 자정 기준)** SCHEDULED/COLLECTING/MATCHING/REBUTTING/VOTING 주제 있으면 409 차단
- 에러 메시지: `같은 날(2026-05-27)에 이미 진행 중인 주제가 있습니다: "..." (VOTING). 매일 1주제만 허용됩니다.`

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `prisma/seed-demo.ts` (전면 재작성) | 매일 1주제 × 5~9매치 구조 + 시민 표 다양 분포 |
| `src/app/api/admin/topics/route.ts` (수정) | 같은 날 SCHEDULED 중복 차단 가드 |
| `src/app/topic/[id]/page.tsx` (신규) | 공개 주제 상세 (매치 통계 + 매치 목록) |
| `src/app/page.tsx` (전면 재작성) | 주제 카드 그리드 (TopicCard 컴포넌트) + Mini 통계 |

### 종단간 검증
- ✅ 홈 주제 카드: "탕수육 (9매치 199표 0/4 → 홍 우세)", "민초 (7매치 115표 3/1)" 등 정상
- ✅ 헤로 LIVE 배지 "LIVE · 시민 평가 중" (VOTING 주제 있을 때만)
- ✅ "지금 평가 중" 섹션 — 챗GPT 주제 카드 노출
- ✅ "최근 종료" 섹션 — 탕수육/민초/축의금/AI친구 카드
- ✅ "다음 매치" 예약 카드 — 퇴근 후 단톡 (내일 SCHEDULED)
- ✅ `/topic/[id]` 페이지 200 + 매치 목록 + 정체/논란 표시
- ✅ 어드민 중복 가드 → 409 + 명확한 에러 메시지

### 컨셉 정렬 회복 (CONCEPT §4.④)
- ✅ 시드 데이터: 매일 1주제만
- ✅ UI: 주제 단위로 묶여 보임 (하루 1주제임이 즉시 인지 가능)
- ✅ 코드: 어드민이 같은 날 중복 주제 못 만들도록 강제
- ✅ Wordle 모델 시각화 — 헤로 카운트다운 + LIVE 배지 + "지금 평가 중" 섹션

### 다음 단계 후보
1. **잔 모션 강화** — 점수 카운트업, 카드 hover 글로우
2. **모바일 직접 점검**
3. **소프트 런칭 준비** (README, 배포)
4. **/today 도 주제 단위로 재구성** (현재는 매치 페어링 후 본인 매치로 보내는 흐름. 주제 진입 → 매치들 보기 → 본인 매치 식별)

---

## 2026-05-28 — Week 2.11, /feed 주제별 그룹화 + 주제별 통계

### 사용자 피드백
> "최근 종료 전체 매치 보기는 왜 토론 주제 중심으로 안 보이지? 섞여있어서 눈에 안 들어와.
> 그리고 토론 주제별로 통계 현황도 알 수 있으면 좋겠어."

### 진단
홈은 주제 카드로 재구성했지만 **/feed 는 여전히 매치 단위 카드 30개 나열** → 같은 주제의 매치들이 흩어져 산만. 게다가 주제별 통계가 없어 "이 주제에서 무슨 일이 있었나" 한눈에 못 봄.

### 결정
- **/feed 를 주제 섹션 구조로 재설계**: 주제 하나가 한 섹션 (헤더 + 통계 + 매치 그리드 + 더 보기).
- **주제별 통계 5종 노출**:
  | 라벨 | 의미 |
  |---|---|
  | 매치 | 그 주제의 매치 총 개수 |
  | 시민 표 | 그 주제의 매치들에 들어온 총 표 수 |
  | 청 / 홍 / 무 | AI 심판 기준 승부 분포 (색 강조) |
  | 🔥 논란 | AI vs 시민 평가 불일치 매치 수 (배지) |
  | 정체 식별률 | 시민들이 정체를 맞춘 비율 — 컨셉 §5 두 번째 정체성의 집계 |
- **매치 미리보기**: 주제당 최대 6매치 → 그 이상은 `+ N매치 더 보기 → /topic/[id]`
- **LIVE 배지**: VOTING 상태 주제는 LIVE 펄스 표시

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/app/feed/page.tsx` (전면 재작성) | 주제 섹션 그룹화, 5종 통계, 매치 미니 카드, 더 보기 링크 |

### 핵심 구현 디테일
- **단일 쿼리로 통계 계산**: `topic.matches.include({ votes: select })` 로 정체 추측 데이터까지 한 번에 fetch. N+1 회피.
- **정체 식별률 계산**: 매치의 `blueSubmission.authorType === "BOT"` 등 실 정체와 vote.guessedBlueIsAi 비교. 정답/전체.
- **주제 8개 까지** (페이지네이션은 V1.1)
- **매치 미니 카드**: 정체 (혹은 🎭 정체 숨김) + 결과 + 표 수 + 🔥 배지 + oneLiner 한 줄 (있을 때)

### 종단간 검증
- ✅ /feed HTTP 200, 8개 주제 모두 노출 (챗GPT VOTING + 7일치 CLOSED)
- ✅ 각 주제마다 헤더 (날짜 + 제목 + LIVE/종료)
- ✅ 통계 5종 노출 — 매치 / 시민 표 / 청홍무 / 논란 / 정체 식별률 (65%, 59%, 57%, 60% 등 합리적 값)
- ✅ 매치 미니 카드 3-그리드 (모바일 1-grid)
- ✅ "+ N매치 더 보기 → /topic/[id]" 링크

### 컨셉 정렬
- ✅ CONCEPT §4.④ "매일 1주제" 가 /feed 에서도 시각화
- ✅ CONCEPT §5 "두 가지 정체성" — 정체 식별률이 주제별로 가시화 (재방문 동기)
- ✅ 컨셉 §10 "쇼 분위기" — LIVE 배지 + 큰 헤더 + 통계 행으로 무대감

### 다음 단계 후보
1. **/today 도 주제 단위로 재구성** (입론 수집 / 반박 / 평가 단계별 UI)
2. **잔 모션 강화** — 카드 hover, 점수 카운트업
3. **모바일 직접 점검**
4. **소프트 런칭 준비**

---

## 2026-05-28 — Week 2.12, "두 주제" 혼동 해소 (라이프사이클 명시화)

### 사용자 피드백
> "다음 매치까지 남아있는 시간이 있고 오늘의 매치로 버튼 클릭하면 바로 매치가 되는 주제 '챗GPT...' 있고, 하단에 다음 매치 '퇴근후단톡' 지금입론 버튼이 있는데 이 둘은 오늘 주제야? 어떤 게 오늘 주제인지 헷갈리네"

### 진단
**모호한 "오늘의 주제" 표현이 두 의미를 합쳐 혼란**:
- 챗GPT (어제 시작 → 지금 VOTING — 관전·투표)
- 퇴근후단톡 (오늘 20:00 시작 → 지금 SCHEDULED — 입론 수집)

문제 4가지:
1. 헤로 "다음 매치까지" — 어느 주제 가리키는지 불명
2. "오늘의 매치로 →" 버튼 → `/today` → VOTING 주제 (챗GPT) → 사용자 의도와 다름
3. "지금 평가 중" 섹션과 헤로 LIVE 배지가 같은 주제 중복 노출
4. "다음 매치 — 지금 입론" 버튼 → `/today` → 챗GPT 노출 (퇴근후단톡 입론 의도 어긋남) — **명백한 버그**

### 결정
- **모호 표현 제거**: "오늘의 매치" / "오늘의 주제" 라는 단일 표현 금지. 명시적 라벨로 분리.
  - `LIVE · 시민 평가 중` — VOTING 주제
  - `다음 라운드 · 입론 수집 중` — SCHEDULED 주제
- **라이프사이클 명시**: 한 주제 = 24시간 라이프사이클 (어제 시작 → 오늘 시민 평가, 오늘 시작 → 오늘 입론). 홈에 두 주제 카드로 명시.
- **`getActiveTopic()` 정책 변경**:
  - `getTopicForOpening()` — SCHEDULED/COLLECTING 우선 (입론 받는 주제)
  - `getTopicInVoting()` — VOTING (관전 대상)
  - 둘이 다른 행동에 매핑됨. /today 는 둘 다 표시.

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/topics.ts` (재작성) | `getTopicForOpening()`, `getTopicInVoting()` 분리. 하위호환 `getActiveTopic()` 유지. |
| `src/app/page.tsx` (수정) | 헤로 카운트다운 라벨 "다음 라운드 시작까지". 모호 CTA 제거. 새 섹션 "지금 활성화된 주제" 에 `ActiveTopicCard` 2종 (voting/opening) 명시적 분리. 하단 중복 "다음 매치" 카드 제거. |
| `src/app/today/page.tsx` (재작성) | 상단: VOTING 주제 관전 안내 (있을 때만). 본문: SCHEDULED 주제 입론 폼. 둘 다 없으면 빈 상태 안내. |
| `src/app/topic/[id]/page.tsx` (수정) | 상태별 CTA — SCHEDULED 면 "입론 작성하기" 버튼, VOTING 면 LIVE 배지 + 관전 안내. |

### UX 흐름 변경 — Before vs After
**Before**:
- 헤로 카운트다운 + "오늘의 매치로 →" → /today → 챗GPT (사용자 의도와 다름)
- 하단 "다음 매치 — 지금 입론" → /today → 챗GPT (버그)

**After**:
- 헤로: "다음 라운드 시작까지 N시간" — 명시
- "지금 활성화된 주제" 섹션:
  - 🔴 LIVE 카드 (챗GPT) → `/topic/[id]` 관전·투표
  - 📅 다음 라운드 카드 (퇴근후단톡) → `/today` 입론 작성
- /today: 위 진행 중 안내 + 아래 입론 폼 (두 주제 분리)
- /topic/[id]: SCHEDULED 면 "입론 작성" CTA, VOTING 이면 LIVE 배지 + 관전 안내

### 종단간 검증
- ✅ 홈 헤로: "다음 라운드 시작까지" 카운트다운만 (모호 표현 제거)
- ✅ "지금 활성화된 주제" 섹션에 LIVE 카드 (관전·투표 →) + 다음 라운드 카드 (가입하고 입론 →)
- ✅ /today: 상단 VOTING 안내 박스 (챗GPT 관전 안내) + 본문 SCHEDULED 입론 폼 (퇴근후단톡)
- ✅ /topic/[id] SCHEDULED 면 입론 CTA, VOTING 이면 관전 안내

### 컨셉 정렬
- ✅ CONCEPT §4.④ "매일 1주제" 가 라이프사이클 phase 별로 시각화 (어제·오늘 두 주제가 다른 단계로 공존)
- ✅ 사용자가 "지금 내가 할 행동" 을 1초에 파악 (관전 / 입론)

### 다음 단계 후보
1. **잔 모션 강화** — 카드 hover, 점수 카운트업
2. **모바일 직접 점검**
3. **소프트 런칭 준비**

---

## 2026-05-28 — Week 2.13, 라이프사이클 명확화 (시간·게이지·카운트다운)

### 사용자 피드백
> "라이브/시민평가중 섹션이랑 다음라운드 입론수집중이랑 시간대 설정이 어떻게 되어있는거야?
> 20시가 아직 안되었는데 입론 작성이 가능한건가? 그 다음에는 20시까지 기다려야하는건가?
> 참여자들이 어떻게 사용하는지 이해를 잘 못하고 있어."

### 진단
컨셉상 라이프사이클(24h) 은 명확하지만 **시드 시각·UI 어디서도 안 보임**:
- 시드 데이터: scheduledDate 가 임의 hour 단위로 흩어져 있어 "어제 20시 시작 / 오늘 22시 voting 진입" 같은 시간 그림이 안 맞음
- UI: 주제가 어느 단계인지 / 다음 단계까지 얼마나 남았는지 보이지 않음
- 정책: 입론 받는 기간이 "SCHEDULED 동안 자유" 인데 사용자에게 안 알림

### 결정 — 24시간 라이프사이클 명시
**한 주제의 24시간 사이클** (KST):
- D-Day 20:00 — 매칭 시작 (status: SCHEDULED → REBUTTING)
- D-Day 20:00 ~ 22:00 — 반박 작성 (2시간)
- D-Day 22:00 — AI 심판 자동 채점 → status: VOTING
- D-Day 22:00 ~ D+1 20:00 — 시민 평가 (22시간, 정체 숨김 유지)
- D+1 20:00 — 정체 공개 + status: CLOSED. 동시에 새 주제 시작.

**입론은 매칭 전까지 언제든 가능** (Option 3 — 진입 마찰 ↓, 컨셉 충실).

### 빌드된 것
| 파일 | 역할 |
|---|---|
| `src/lib/time.ts` (확장) | `dailyDropAt(daysOffset)`, `getNextPhaseAt(topic)`, `getPhaseIndex(status)` |
| `src/components/phase-gauge.tsx` (신규) | 4단계 게이지 (입론 › 반박 › 평가 › 종료) — 현재 단계 강조 |
| `prisma/seed-demo.ts` (수정) | scheduledDate = `dailyDropAt(daysOffset)` 로 정확한 20:00 KST. CLOSED 의 revealedAt = scheduledDate + 24h. |
| `src/app/page.tsx` (수정) | `ActiveTopicCard` 에 `PhaseGauge` + 다음 단계 카운트다운 박스 |
| `src/app/topic/[id]/page.tsx` (수정) | 주제 헤더에 PhaseGauge + "{다음 단계} 까지 N시간" 카운트다운 |

### 시드 데이터 시간 (재정렬)
```
daysOffset → scheduledDate (KST)        status      현재 phase
   -8 ~ -2  → N일 전 20:00              CLOSED      종료 (정체 공개됨)
   -1       → 어제 20:00                VOTING      시민 평가 중 (~ 오늘 20:00 종료)
    0       → 오늘 20:00 (미래)          SCHEDULED   입론 수집 중 (지금 입론 가능)
```

### UI 패턴 (모든 주제 카드 공통)
```
[LIVE 배지 또는 다음 라운드 배지]
주제 제목
[입론 › 반박 › 평가 › ▶ 종료]   ← PhaseGauge
┌────────────────────────────┐
│ {다음 단계} 까지   03:24:17  │   ← 카운트다운 박스
└────────────────────────────┘
설명 + CTA 버튼
```

### 사용자가 어떻게 쓰는지 (실제 시나리오)
1. 오늘 14:00 사용자가 홈 접속
2. 두 활성 주제 명시적 노출:
   - 🔴 LIVE · 시민 평가 중 — **챗GPT** (어제 20시 시작, 오늘 20시 종료) → "정체 공개까지 05:34:11" 카운트다운
   - 📅 다음 라운드 · 입론 수집 중 — **퇴근후단톡** (오늘 20시 시작) → "매칭 시작까지 05:34:11" 카운트다운
3. 사용자는 두 가지 행동:
   - 챗GPT 매치들 **관전·투표** (정체는 오늘 20시 공개)
   - 퇴근후단톡에 **미리 입론 작성** (오늘 20:00 매칭에 들어감)
4. 오늘 20:00 KST — 챗GPT 정체 공개 + 퇴근후단톡 매칭 자동 실행

### 종단간 검증
- ✅ VOTING 챗GPT: scheduledDate `2026-05-27 20:00 KST` (어제 20시 정확)
- ✅ SCHEDULED 퇴근후단톡: scheduledDate `2026-05-28 20:00 KST` (오늘 20시 정확)
- ✅ 홈 카드에 PhaseGauge 노출 (입론 12개·반박 6·평가 10·종료 18 카운트)
- ✅ 다음 단계 카운트다운 노출 ("매칭 시작" / "정체 공개")

### 컨셉 정렬
- ✅ CONCEPT §4.④ 매일 1주제 24시간 사이클 — 시간·게이지·카운트다운 3중 가시화
- ✅ "Wordle 모델" 강제 집중 — 매칭은 20:00 일괄, 입론은 미리 가능 (균형)

### 다음 단계 후보
1. **잔 모션 강화** — 카드 hover, 점수 카운트업
2. **모바일 직접 점검**
3. **소프트 런칭 준비**

---

## (이후 작성 예정)
