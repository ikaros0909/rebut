# REBUT 수동 QA 가이드 (모바일·브라우저)

이 문서는 사용자가 직접 브라우저 / 모바일에서 MVP 흐름을 점검할 때의 시나리오와 체크리스트.

---

## 0. 서버 띄우기

```bash
# .env 에 본인 이메일 추가 (어드민 권한)
# ADMIN_EMAILS="ikaros0909@gmail.com"

# 비용 0으로 흐름만 점검 (추천)
$env:USE_MOCK_AI="true"
$env:ENABLE_CRON="false"           # 자동 cron 비활성. 어드민이 수동 트리거.
pnpm dev

# → http://localhost:3000 또는 http://<ip>:3000 (모바일)
```

모바일에서 점검할 거면 같은 Wi-Fi 의 PC IP 로 접속. (next.config.ts 에 `allowedDevOrigins` 이미 설정)

---

## 1. 점검 시나리오 (5분짜리 풀 라이프사이클)

**A. 어드민 계정 가입**
1. `/sign-up` 진입 → 이메일 (ADMIN_EMAILS 에 등록한 것) + 닉네임 + 비밀번호 → 가입
2. 자동 로그인 후 홈으로

**B. 주제 등록**
3. 헤더에 닉네임 클릭 → 본인 프로필 진입 (전적 0/0 확인)
4. 주소창에서 `/admin/topics` 진입 (어드민만 접근 가능)
5. "새 주제 등록" 폼 → 제목 예: `탕수육은 부먹인가 찍먹인가` → 등록

**C. 두 번째 계정 가입 + 입론** (PC 시크릿창 또는 모바일)
6. 같은 주소에 시크릿창으로 `/sign-up` → 다른 이메일/닉네임으로 가입
7. `/today` 진입 → 주제 노출 확인 → 60초 타이머 + 입론 작성 (50자 이상)
8. "입론 제출" → "입론 제출 완료" 메시지

**D. 어드민 계정에서도 입론**
9. 어드민 계정으로 돌아와 `/today` → 본인도 입론 제출

**E. 매칭 트리거**
10. `/admin/topics` → 방금 만든 주제 클릭 → 상세 페이지
11. "매칭 시작" 버튼 → 확인 → 약 30초 후 매치 목록 등장
12. HH/HB/BB 매치들이 카운트되어야 함 (인간 2명이면 보통 HH 1 + BB 1)

**F. 반박 작성**
13. 시크릿창 사용자: `/today` → "반박하러 가기" → 매치 페이지 진입
14. 상대 입론 보고 60초 안에 반박 작성 → "반박 제출"
15. "심판 채점 중..." 메시지 확인
16. 어드민 계정도 동일하게 본인 매치에서 반박

**G. 시민 평가** (3번째 계정 또는 두 계정으로 교차)
17. 다른 계정 (본인 매치 아닌 사람) 로그인
18. `/feed` 또는 매치 URL 직접 진입
19. 매치가 VOTING 상태 → 60초 시청 후 "청/홍" 선택 + 정체 추측 (선택) → 투표
20. "본인이 참여한 매치는 평가할 수 없습니다" 거부도 확인 (본인 매치에 들어가 봤을 때)

**H. 매치 종료 + 정체 공개**
21. `/admin/topics/[id]` → 각 매치의 "🎭 정체 공개" 버튼
22. 매치 페이지 새로고침 → 정체 공개 + AI 결과 + 시민 결과 + 결과 카드 링크

**I. 복수전**
23. 본인이 진 매치에서 "🥊 복수전 신청" 버튼 (이긴 사람은 버튼 없음)
24. 다음 라운드 새 주제 등록 + 입론 → 매칭 시 같은 봇/사람과 우선 페어링 확인 (`rematchesFulfilled: N`)

**J. 결과 카드 + SNS**
25. CLOSED 매치에서 "🖼 결과 카드" 클릭 → 1080×1080 PNG 새 탭
26. "𝕏 트위터 공유" 클릭 → 트윗 작성창 열림 (인텐트)
27. "🔗 링크 복사" 클릭 → 클립보드 복사 확인
28. 트위터/슬랙 등에 링크 붙여보면 OG 카드 미리보기 자동 노출

**K. 랭킹 + 프로필**
29. `/leaderboard` → 파이터 TOP + 심판 TOP (3표 미만이면 비어있음)
30. 닉네임 클릭 → 프로필 페이지로 이동
31. 본인 닉네임 클릭 = `/me` 동작 동일

---

## 2. 모바일 체크리스트

작은 화면(< 400px)에서 깨질 만한 곳들. 각 항목 OK / 깨짐 / 어색 표시.

- [ ] 홈 `/` — 가운데 정렬, 로그인 버튼 잘 보이는가
- [ ] 가입 `/sign-up` — 입력창 가로 폭, 키보드 올라올 때 폼 안 가리는가
- [ ] 오늘 `/today` — 주제 글자 크기 적절, 텍스트 영역 사용 가능
- [ ] 매치 `/match/[id]` (VOTING) — 청/홍 버튼 누르기 쉬운가, 60초 카운트다운 보이는가
- [ ] 매치 (CLOSED) — VerdictBanner 가 2단으로 잘 쪼개지는가 (1단으로 fallback 됨)
- [ ] 점수 4-grid — 모바일에서도 가독성 OK?
- [ ] 어드민 `/admin/topics/[id]` — 매치 목록 한 줄에 다 안 들어가도 wrap 되는가
- [ ] 결과 카드 (`/api/og/match/[id]`) — 1:1 이미지라 모바일도 그대로 가운데 노출
- [ ] 피드 `/feed` — 카드 truncate 정상, 정체 아이콘 보이는가
- [ ] 랭킹 `/leaderboard` — 순위 + 닉네임 + 점수 안 깨지는가
- [ ] 프로필 `/u/[nickname]` — 3-stat 그리드 잘 보이는가

---

## 3. 자주 깨지는 패턴 (사전 알림)

- **카드 v2 의 🔥 논란 / ⚡ 만장일치 KO 배지** — 시민 표가 있고 AI 결과와 비교 가능할 때만 노출. 시드 데이터로는 거의 안 잡힘 → 사용자가 직접 투표해야 시각 확인 가능.
- **/today 가 옛 주제를 보여줌** — 모든 매치 close 됐어도 Topic.status 가 자동 안 바뀜 → 어드민이 매치를 다 close 하면 Topic 도 자동 CLOSED (스케줄러 closeDay 가 처리). 수동 점검 시엔 closeDay 한 번 호출.

```bash
# 어드민 세션 또는 CRON_SECRET 헤더로:
curl -X POST http://localhost:3000/api/cron/close-day -b cookies.txt
```

- **Topic 자동 close 안 됨**: 매치가 모두 CLOSED 가 아니라 일부 VOTING/REBUTTING 남아있으면 Topic 은 그대로. 정상 정책.

---

## 4. 빠른 데이터 리셋

전부 새로 시작하려면:

```bash
# 1. 모든 매치/입론/투표/도전 삭제 (User 와 Bot 은 유지)
node -e "
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
process.loadEnvFile();
const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
(async () => {
  await p.vote.deleteMany();
  await p.rematchRequest.deleteMany();
  await p.match.deleteMany();
  await p.submission.deleteMany();
  await p.topic.deleteMany();
  await p.user.updateMany({ data: { wins: 0, losses: 0, judgeCorrect: 0, judgeTotal: 0 } });
  await p.bot.updateMany({ data: { wins: 0, losses: 0 } });
  console.log('reset');
  await p.\$disconnect();
})();
"

# 2. 봇 + 샘플 주제 재시드
pnpm db:seed
```

전부 (User 포함) 리셋하고 싶으면:

```bash
pnpm prisma:reset
pnpm db:seed
```

---

## 5. 발견한 버그·UX 개선점 기록

사용자가 점검 후 발견하는 항목은 `02_DEV_LOG.md` 의 새 섹션에 기록하면 다음 폴리시 라운드에서 일괄 처리.
