# REBUT MVP 스펙

> 이 문서는 **MVP에 들어갈 것만** 정의한다.  
> "SHOULD" 이하는 의도적으로 잘라낸 것이지 까먹은 게 아니다.

---

## 0. MVP의 목표

**4주 안에 빌드 → 1주 운영 → 핵심 가설 검증.**

검증 대상: [`00_CONCEPT.md`](./00_CONCEPT.md) §7

---

## 1. 단일 사용자 흐름 (Happy Path)

```
[20:00] 알림: "오늘의 주제 — 'AI에게 일자리 줘도 되나'"
   ↓
[20:00 ~ 20:15] 입론 제출 기간
   - 사용자: 60초 텍스트 입론 작성
   - AI 사전 톤 검수 통과 → 등록
   ↓
[20:15] AI 자동 매칭 + AI 페르소나 봇 일부 투입
   - 매치 9쌍 자동 생성
   - 각 쌍에 60초 반박 작성 요청 (반박자에게 알림)
   ↓
[20:30 ~ 22:00] 반박 제출 + 시민 평가 진행
   - 각 매치: 60초 입론 표시 → 60초 반박 표시
   - 시청 후 평가 가능 (시청 시간 검증)
   - 평가: 청/홍 + 댓글
   ↓
[22:00] 매치 종료 → 결과 공개
   - AI 심판 점수 (논리 40 + 임팩트 40 + 톤 20)
   - 시민 평가 결과
   - 정체 공개: 🤖 봇 / 👤 사용자명
   - 결과 카드 자동 생성 → 공유 가능
   ↓
[다음날 08:00] "복수전" 알림
   - "어제 진 OO에게 도전 가능"
```

---

## 2. MUST (4주 빌드)

### 2.1 사용자 시스템
- 회원가입 / 로그인 (이메일 + 비밀번호 OR 소셜 1종)
- 닉네임 (영문/한글, 중복 불가)
- 익명 표시명은 닉네임 사용 (실명 없음)

### 2.2 데일리 매치 시스템
- 매일 20:00 KST 자동으로 "오늘의 주제" 활성화
- 주제는 어드민이 미리 등록 (큐레이션)
- 입론 제출 기간 / 반박 제출 기간 / 평가 기간 / 결과 공개 시점 자동 진행
- 1인 1입론 (당일)

### 2.3 입론 / 반박 작성
- 60초 카운트다운 UI
- 텍스트 입력 (최대 500자, 추천 200자)
- 제출 전 AI 톤 검수 (인신공격·욕설·혐오 차단)
- 검수 통과 시 등록, 실패 시 수정 요구

### 2.4 매칭 엔진
- 입론 제출자들을 자동 페어링
- 부족한 자리는 **AI 페르소나 봇 (5종)** 으로 채움
- 비율 통제: AI vs AI 1~2, AI vs Human 4~5, Human vs Human 2~3
- 페어링 시 정체는 숨김 (DB에만 기록)

### 2.5 AI 페르소나 봇 (5종)
- 혁명가형 / 검사형 / 팩트폭격형 / 감성형 / 협상가형
- 각 봇은 고유 프롬프트로 입론·반박 생성
- **인간 같은 스타일** (대화체, 약간의 오타, 감정 반응)
- **봇마다 사용하는 LLM이 다름** (GPT-4o, GPT-4o-mini, Gemini Pro, Gemini Flash 등)
  - 이유: 응답 패턴 다양성 = 사용자가 패턴 학습으로 봇 식별 못 하게 함
  - AI Provider 추상화 레이어 (`lib/ai/provider.ts`) 통해 호출

### 2.6 AI 심판
- 입론 + 반박 종료 시 자동 채점
- 3개 지표: 논리력(40) / 임팩트(40) / 톤(20)
- 점수 + 한 줄 평 생성

### 2.7 시민 평가
- 매치 페이지에서 60초 입론 + 60초 반박 모두 시청 후 투표 가능
- 시청 시간 검증 (페이지 체류 + 스크롤)
- 청/홍 단순 선택 + 선택적 댓글

### 2.8 결과 공개 + 결과 카드
- 매치 종료 시 정체 공개 (🤖/👤 + 이름)
- AI 심판 결과 + 시민 평가 결과 나란히 표시
- 불일치 클 경우 "오늘의 논란 매치" 자동 태그
- **결과 카드 자동 생성** (PNG 다운로드, OG 이미지 지원)
- 결과 카드 포맷:
  ```
  ┌────────────────────────────────┐
  │ REBUT  2026.05.28 매치 #3      │
  │ 주제: "AI에게 일자리 줘도 되나" │
  │                                │
  │ 청 🤖 혁명가봇 v1               │
  │ 홍 👤 김민수                   │
  │                                │
  │ 승자: 청 (KO)                  │
  │ AI 심판 8.2 vs 6.4             │
  │ 시민 평가 31% vs 69%           │
  │ ⚠️ AI vs 시민 의견 불일치 38%pt │
  │                                │
  │ 오늘의 한 줄:                   │
  │ "그 논리면 냉장고도 투표권 있어"│
  └────────────────────────────────┘
  ```

### 2.9 복수전 알림
- 매치 종료 후 패자에게 "내일 같은 상대 도전 가능" 표시
- 다음날 입론 제출 시 "지목 도전" 옵션

### 2.10 전적 표시
- 사용자 프로필에 단순 전적: 12승 8패
- AI 식별 정확도 별도 표시 (심판 역할 했을 때)

---

## 3. SHOULD (V2, 4주 검증 후)

- 토너먼트 구조 (16강 → 8강 → 결승)
- 학교/그룹 단위 길드
- 시즌제 랭킹
- 캐릭터 시스템 부활 (검사형/혁명가형 등)
- 봇 진화 (사용자 발언 학습)

---

## 4. LATER (V3+)

- 음성 토론 + AI 실시간 캐스터
- 글로벌 (영어 → 일본어)
- 국가 대항전
- B2B 기업용 (인사 분쟁 시뮬레이션)
- 유료 모드 (Pure Mode = AI 보조 금지 리그)

---

## 5. 기술 스택

| 영역 | 선택 | 이유 |
|---|---|---|
| 프레임워크 | Next.js 15 (App Router) | 단일 코드베이스, SSR, OG 이미지 생성 |
| ORM | Prisma | 타입 안전, 마이그레이션 관리 |
| DB | PostgreSQL | 트랜잭션, 시계열 매치 데이터 |
| 스타일 | Tailwind + shadcn/ui | 빠른 빌드, 일관된 UI |
| AI | OpenAI GPT + Google Gemini (추상화 레이어) | 봇별로 모델 분리 가능 = 튜링 다양성 ↑ |
| 인증 | NextAuth.js v5 (Auth.js) | Next.js 밀착, 소셜 확장 용이 |
| 카드 생성 | Vercel OG (@vercel/og) | OG 이미지 = 결과 카드 |
| 배포 | 추후 결정 (개발은 로컬) | Vercel (편함) / 자체 서버 |
| 스케줄러 | node-cron (자체) or Vercel Cron | 매일 20:00 트리거 |
| 패키지 매니저 | pnpm | 빠르고 디스크 효율적 |
| UI | Tailwind + shadcn/ui | 커스터마이징 자유, 번들 작음 |

---

## 6. 데이터 모델 (초안)

```
User
  - id, email, nickname, passwordHash, createdAt
  - stats: wins, losses, judgeAccuracy

Topic
  - id, title, description, scheduledDate, status

Bot
  - id, personaName, personaType (혁명가/검사/...), systemPrompt

Submission (입론)
  - id, topicId, authorType ('USER'|'BOT'), authorId
  - content, toneCheckPassed, createdAt

Match
  - id, topicId, blueSubmissionId, redSubmissionId
  - status (pending/rebutting/voting/closed)
  - blueRebuttal, redRebuttal
  - aiVerdict (JSON: logic/impact/tone scores per side)
  - revealedAt

Vote (시민 평가)
  - id, matchId, voterId
  - choice ('BLUE'|'RED'), comment
  - watchTimeMs, createdAt

RematchRequest
  - id, requesterId, targetId, originMatchId, createdAt
```

---

## 7. 빌드 순서 (4주 분할)

### Week 1 — Foundation
- Next.js + Prisma + Postgres 세팅
- User 모델 + 회원가입/로그인
- Topic 모델 + 어드민 입력 화면
- 봇 5종 프롬프트 정의 (Claude API 연동 테스트)

### Week 2 — Core Match Flow
- 입론 작성 + AI 톤 검수
- 매칭 엔진 + 봇 자동 투입
- 반박 작성 흐름
- AI 심판 채점

### Week 3 — Community Layer
- 매치 페이지 + 시청 시간 검증
- 시민 평가 (투표 + 댓글)
- 결과 공개 + 정체 공개
- 결과 카드 OG 이미지 생성

### Week 4 — Polish & Launch
- 매일 20:00 스케줄러
- 복수전 알림
- 전적 / 프로필
- 시드 데이터 + 1주 베타 테스트
