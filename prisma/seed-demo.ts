// REBUT 데모 시드 — 컨셉 충실 (CONCEPT §4.④: "매일 1주제 × 다수 매치").
//
// 생성:
//   - 가짜 사용자 30명 (한국 학생/디씨 톤 닉네임)
//   - 과거 7일치: 매일 1개 주제 + 5~9 매치 (CLOSED + revealedAt = 그날)
//   - 오늘: 1개 주제 VOTING (3매치, 시민 표 일부)
//   - 내일(미래): 1개 주제 SCHEDULED (매치 없음, 입론 수집 전)
//
// 실행: pnpm db:seed:demo
//
// 정책: 멱등 (같은 닉네임/주제 있으면 skip).

import { PrismaClient, type MatchStatus } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PERSONAS } from "../src/lib/ai/personas";
import { dailyDropAt } from "../src/lib/time";

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch {}
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL 이 필요합니다.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// ─── 데이터 풀 ─────────────────────────────────────────────────

const NICKNAMES = [
  "키보드한사발", "논리못참아", "팩트포메이션", "드립장인김씨",
  "현직변호사아님", "토론광년", "이성쟁이", "쉿너TMI야",
  "오늘도패배", "결국내가맞음", "한판더할까", "말빨끝판왕",
  "이론은이론", "현실은달라", "냉정한토끼", "감성의달인",
  "검사출신가짜", "혁명가워너비", "협상의달인", "팩트만쏘리",
  "야자안한놈", "독서실주민", "PPT장인", "발표불안러",
  "MZ를대표해서", "꼰대가왔다", "중립충수호자", "그래서뭐어쩌라고",
  "토론은취미", "한마디만더해",
];

// 7 일치 주제 + 오늘 (VOTING) + 내일 (SCHEDULED) = 9 주제
const TOPICS = [
  { title: "탕수육은 부먹인가 찍먹인가", desc: "한국인의 영원한 떡밥. AI 도 결판 못 낸다." },
  { title: "민초는 음식인가 치약인가", desc: "혀에 닿는 순간 호불호가 갈라진다." },
  { title: "결혼식 축의금 10만원은 적당한가", desc: "친한 친구는? 같은 회사는? 기준이 뭔가." },
  { title: "AI 친구는 인간 친구를 대체할 수 있나", desc: "외로움을 채울 수 있다면 그게 친구 아닌가." },
  { title: "학교에서 핸드폰 사용을 막아야 하나", desc: "교육 도구 vs 집중 방해. 합의점은." },
  { title: "자율 주행이 인간 운전자보다 안전한가", desc: "데이터는 그렇다는데, 직감은 다르다." },
  { title: "SNS 는 사람을 외롭게 만드는가", desc: "연결됐는데 더 외로운 이 모순." },
  // 오늘 VOTING
  { title: "챗GPT 시대에 코딩을 배워야 하나", desc: "어차피 AI 가 짜는데, 굳이?" },
  // 내일 SCHEDULED
  { title: "퇴근 후 회사 단톡 답장은 업무인가", desc: "사적 시간 침해 vs 동료 예의." },
];

const OPENINGS = [
  "솔직히 이 논쟁은 시작부터 잘못된 거 같음. 양쪽 다 자기 입장 강조하느라 정작 진짜 문제는 안 보고 있잖아. 핵심은 누가 더 합리적이냐가 아니라 누가 더 책임지냐임. 그 관점에서 보면 답은 명확함.",
  "내 입장은 명확함. 통계도 그렇고 주변 케이스도 그렇고 한쪽으로 압도적으로 쏠려 있음. 반대 쪽 주장은 듣기엔 그럴듯한데 실제 상황에 대입하면 무너짐. 직접 겪어본 사람이면 다 안다.",
  "사람들이 자꾸 감정으로 접근하는데 이건 그냥 데이터 싸움임. 숫자가 모든 걸 말함. 그리고 그 숫자가 가리키는 방향은 한 쪽임. 감정으로 반박해봤자 결국 숫자 앞에선 무너진다.",
  "근본부터 짚자. 우리가 이 문제를 왜 토론하고 있냐. 그게 문제가 되는 사회 자체가 비정상인 거임. 토론할 시간에 시스템을 바꿔야 함. 입장 차이가 아니라 구조의 문제.",
  "내 친구가 정확히 이 케이스였음. 결과 어땠는지 아는가? 6개월 만에 후회했고 1년 만에 인정했음. 이게 한 명의 사례가 아니라 주변에 똑같은 케이스가 적어도 다섯은 됨. 데이터로는 안 잡히는 진짜 패턴.",
  "그 입장도 일리 있어요. 일부 케이스에선 맞을 수도 있고. 근데 일반화하기엔 위험함. 우리가 보고 있는 게 진짜 평균이 아니라 그저 큰 목소리일 가능성이 큼. 한 발짝 떨어져서 봐야 함.",
  "이건 단순한 호불호 문제가 아니라 정의의 문제임. 어느 쪽이 옳냐가 아니라 어느 쪽이 더 많은 사람을 보호하느냐. 그 관점에서 보면 자명함. 반대 입장이 약자에게 더 큰 부담을 지운다는 건 외면할 수 없음.",
  "데이터는 의외로 반대를 가리키고 있음. 미국·일본·EU 사례 다 비슷한 결론. 한국만 유독 다른 길로 갈 이유가 없음. 결국 시간 문제고, 빠를수록 좋음. 늦으면 비용은 우리가 다 안는다.",
  "양쪽 다 너무 강하게 가는데 사실 중간 어딘가가 답일 가능성이 큼. 다만 우선순위는 명확함. 이번엔 한 쪽을 좀 더 들어줘야 균형이 맞춰진다는 거. 영구적인 답이 아니라 시기적 답.",
  "이거 안 해봤으면 말을 마라. 직접 해보면 생각이 180도 바뀜. 머리로만 생각하는 사람들이 자기 합리화로 반대하는 거고, 실제 경험자들은 다 한쪽으로 모인다. 그게 신호임.",
  "이론적으로는 그럴듯한데 현실은 다름. 실제 적용해보면 무수한 변수 때문에 안 맞는 케이스가 절반 이상임. 깔끔한 답이 있다고 믿는 것 자체가 순진한 발상이고, 결국 케이스별로 봐야 함.",
  "단순한 비교가 아님. 시간 축을 넣어보면 답이 바뀜. 지금 당장은 맞을 수 있지만 5년 뒤엔 정반대일 가능성이 큼. 그래서 결정은 단기 효과가 아니라 장기 방향성으로 해야 함.",
];

const REBUTTALS = [
  "방금 그 논리에서 한 가지가 빠졌어요. 본인이 든 사례는 너무 극단적인 케이스인 거지 평균은 그게 아님. 평균을 들면 정반대 결론 나옴. 한 명의 강한 사례로 만 명의 평범한 사례를 덮을 순 없죠.",
  "통계 좋아하시는데 그 통계의 표본 자체가 편향돼 있음. 자기 입장에 유리한 데이터만 골라온 거잖아요. 반대 데이터도 같은 양이 있고 오히려 더 신뢰도 높은 출처에서 나옴. 그건 왜 빼고 얘기하나.",
  "그 전제부터 문제가 있음. \"모두에게 적용된다\"고 가정하는데 사람마다 상황이 다른데 어떻게 일반화함. 본인 케이스에선 맞을지 모르지만 다른 사람에겐 정반대로 작동함. 일반화의 오류임.",
  "감정으로 호소하는 건 알겠는데 그건 토론이 아니라 설득의 단계임. 우리는 지금 \"옳고 그름\"을 가리는 중이지 \"불쌍하다\"를 다투는 중이 아님. 사실관계로 돌아가서 다시 짚어봅시다.",
  "사례 한두 개로 일반화 못 함. 그게 통계학 기본임. 본인은 운 좋게 한쪽 케이스만 본 거고, 반대 결과를 낸 케이스가 훨씬 많음. 본인 친구가 후회한 게 \"증거\"라고 말하기엔 표본이 너무 작음.",
  "그 \"근본\" 얘기 자체가 회피임. 지금 우리가 다투는 건 \"이 상황에서 어떻게 할 거냐\"인데 본인은 \"이 상황 자체를 바꾸자\"고 말함. 그건 다른 토론임. 지금 질문에 직접 답해야지.",
  "냉장고 비유는 재밌긴 한데 비유가 너무 약함. 사람과 사물은 다른 거잖아요. 그렇게 비유로 빠지기 시작하면 어떤 논점도 결국 \"억지 비유 vs 억지 비유\"가 됨. 비유 말고 직접 논거 주세요.",
  "그 입장에서 가장 큰 약점은 시간임. 지금은 맞을지 모르지만 5년 뒤에도 같은 말 할 수 있나? 본인 주장은 현재 스냅샷에 의존하는데, 본질을 보면 트렌드는 정반대로 가고 있음.",
  "양쪽 다 일리 있다는 식의 정리는 사실상 본인 입장 회피임. 토론의 책임을 안 지겠다는 거. 두 입장이 진짜 동등하다고 생각하면 그렇게 말해야지, 본인 입장은 슬쩍 더 강조하면서 \"중립\"인 척하면 안 됨.",
  "직접 해봤다고 다 옳다는 건 경험 만능주의임. 직접 안 해도 데이터·연구·이론으로 더 잘 볼 수도 있음. 본인 경험은 본인에게만 절대적이지, 다른 사람에겐 그냥 한 명의 일화일 뿐임.",
  "본인이 말한 \"책임\" 이라는 단어가 결국 누구의 책임인지 모호함. 책임은 분담되는 것이지 한쪽이 다 지는 게 아님. 책임 카드를 꺼내는 순간 토론이 도덕 우위 경쟁으로 변질됨.",
  "그 \"장기적으로\" 는 모든 입장이 쓰는 만능 카드임. 본인 입장 약점을 \"시간 지나면 해결됨\" 으로 무마하는 거. 지금 당장의 비용을 누가 안을 거냐는 질문엔 답을 안 함.",
];

const ONE_LINERS = [
  "그 논리면 냉장고도 투표권 있겠다",
  "통계 보고 말해라 진짜",
  "본인 사례는 본인 사례지 통계가 아님",
  "이건 토론이 아니라 우격다짐",
  "5년 뒤에도 같은 말 할 수 있냐",
  "감정이 아니라 사실로 와라",
  "그 전제부터 무너졌다",
  "비유 그만하고 논거 가져와",
  "중립인 척하는 게 가장 비겁함",
  "결국 직접 해본 사람이 이긴다",
  "데이터는 의외로 반대를 가리킨다",
  "이건 책임의 문제지 호불호 문제 아님",
  "장기적으로 만능 카드 그만 써라",
  "지금 당장 비용 누가 안을지부터 답해라",
];

const SUMMARIES = [
  "논리 우위, 다만 표현이 정돈됨",
  "임팩트 한 방으로 흐름 가져감",
  "전제부터 흔든 게 결정적",
  "약점 인정한 게 오히려 강함",
  "사례 풍부함이 논리를 보강",
  "감정과 이성 균형 잡힘",
  "단호한 어조가 무게감 더함",
  "박빙 — 양쪽 다 단단함",
];

// ─── 유틸 ─────────────────────────────────────────────────

function shuffleSeeded<T>(arr: T[], seed = 7): T[] {
  const out = arr.slice();
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1103515245 + 12345) >>> 0;
    return (s & 0x7fffffff) / 0x7fffffff;
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ─── 시드 본체 ─────────────────────────────────────────────

async function main() {
  console.log("─── 가짜 사용자 30명 ───");
  const passwordHash = await bcrypt.hash("seedpass123", 10);
  const seedUsers: { id: string; nickname: string }[] = [];
  for (const nickname of NICKNAMES) {
    const u = await prisma.user.upsert({
      where: { nickname },
      update: {},
      create: {
        email: `${nickname.toLowerCase()}@rebut.seed`,
        nickname,
        passwordHash,
      },
      select: { id: true, nickname: true },
    });
    seedUsers.push(u);
  }
  console.log(`  ✓ ${seedUsers.length}명`);

  console.log("\n─── 봇 5종 확인 ───");
  const bots = await prisma.bot.findMany({ select: { id: true, personaName: true } });
  if (bots.length === 0) {
    throw new Error("Bot 시드가 없습니다. 먼저 `pnpm db:seed` 를 실행하세요.");
  }
  const botByName = new Map(bots.map((b) => [b.personaName, b]));
  console.log(`  ✓ ${bots.length}종`);

  console.log("\n─── 주제 9개 (매일 1주제) + 매치들 ───");

  // 매일 1주제 × 24시간 라이프사이클. scheduledDate = 그 주제의 D-Day 20:00 KST.
  //   - daysOffset=0: 오늘 20:00 KST 시작 → 내일 20:00 종료 예정. 현재 SCHEDULED (입론 수집).
  //   - daysOffset=-1: 어제 20:00 KST 시작 → 오늘 20:00 종료 예정. 현재 VOTING (시민 평가).
  //   - daysOffset=-2 ~ -7: 이미 종료. CLOSED. revealedAt = scheduledDate + 24h.
  type DayPlan = {
    title: string;
    desc: string;
    daysOffset: number;
    topicStatus: "CLOSED" | "VOTING" | "SCHEDULED";
    matchCount: number;
  };
  const days: DayPlan[] = [
    // 7일치 CLOSED (-2 ~ -7 + -8). 가까운 게 먼저.
    { title: TOPICS[0].title, desc: TOPICS[0].desc, daysOffset: -2, topicStatus: "CLOSED", matchCount: 9 },
    { title: TOPICS[1].title, desc: TOPICS[1].desc, daysOffset: -3, topicStatus: "CLOSED", matchCount: 7 },
    { title: TOPICS[2].title, desc: TOPICS[2].desc, daysOffset: -4, topicStatus: "CLOSED", matchCount: 9 },
    { title: TOPICS[3].title, desc: TOPICS[3].desc, daysOffset: -5, topicStatus: "CLOSED", matchCount: 6 },
    { title: TOPICS[4].title, desc: TOPICS[4].desc, daysOffset: -6, topicStatus: "CLOSED", matchCount: 8 },
    { title: TOPICS[5].title, desc: TOPICS[5].desc, daysOffset: -7, topicStatus: "CLOSED", matchCount: 5 },
    { title: TOPICS[6].title, desc: TOPICS[6].desc, daysOffset: -8, topicStatus: "CLOSED", matchCount: 7 },
    // 어제 20:00 시작 → 오늘 22:00 KST 부터 voting → 오늘 20:00 KST 종료 예정
    { title: TOPICS[7].title, desc: TOPICS[7].desc, daysOffset: -1, topicStatus: "VOTING", matchCount: 3 },
    // 오늘 20:00 KST 시작 예정 → 지금은 입론 수집
    { title: TOPICS[8].title, desc: TOPICS[8].desc, daysOffset: 0, topicStatus: "SCHEDULED", matchCount: 0 },
  ];

  // 풀 셔플
  const opShuf = shuffleSeeded(OPENINGS, 11);
  const reShuf = shuffleSeeded(REBUTTALS, 23);
  const olShuf = shuffleSeeded(ONE_LINERS, 37);
  const smShuf = shuffleSeeded(SUMMARIES, 53);
  let opC = 0, reC = 0, olC = 0, smC = 0;

  // 한 주제 안에서 인간/봇 분배 정책. n 매치라면:
  //   HH 1~3, HB 4~5, BB 1~2 — CONCEPT §4.② 비율 흉내.
  function distributeMatchKinds(n: number): Array<"HH" | "HB" | "BB"> {
    if (n === 0) return [];
    const r = rand(n * 41);
    const kinds: Array<"HH" | "HB" | "BB"> = [];
    // 비율: 30% HH, 50% HB, 20% BB
    const hh = Math.max(1, Math.round(n * 0.3));
    const bb = Math.max(1, Math.round(n * 0.2));
    const hb = Math.max(0, n - hh - bb);
    for (let i = 0; i < hh; i++) kinds.push("HH");
    for (let i = 0; i < hb; i++) kinds.push("HB");
    for (let i = 0; i < bb; i++) kinds.push("BB");
    return shuffleSeeded(kinds, Math.floor(r() * 1000));
  }

  let totalMatches = 0;
  for (let di = 0; di < days.length; di++) {
    const d = days[di];

    // 같은 제목 이미 있으면 skip
    const existing = await prisma.topic.findFirst({ where: { title: d.title }, select: { id: true } });
    if (existing) {
      console.log(`  - "${d.title}" 이미 존재. skip`);
      continue;
    }

    const scheduledDate = dailyDropAt(d.daysOffset);
    // CLOSED 매치는 revealedAt = scheduledDate + 24h (다음날 20:00 KST 종료).
    const revealedAtForClosed = new Date(scheduledDate.getTime() + 24 * 60 * 60 * 1000);
    const topic = await prisma.topic.create({
      data: {
        title: d.title,
        description: d.desc,
        scheduledDate,
        status: d.topicStatus,
      },
      select: { id: true, title: true },
    });

    if (d.matchCount === 0) {
      console.log(`  ✓ "${topic.title}" (${d.topicStatus}) — 0 매치 (예약만)`);
      continue;
    }

    // 사용자 풀 셔플 (주제별로 다르게)
    const usersForDay = shuffleSeeded(seedUsers, di * 73);
    const personasForDay = shuffleSeeded(PERSONAS, di * 97);
    let userIdx = 0;
    let personaIdx = 0;

    const matchStatus: MatchStatus = d.topicStatus === "VOTING" ? "VOTING" : "CLOSED";
    const kinds = distributeMatchKinds(d.matchCount);

    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i];
      const blueType = kind === "BB" ? "BOT" : "USER";
      const redType = kind === "HH" ? "USER" : "BOT";

      // 작성자 배정
      const blueAuthor =
        blueType === "USER"
          ? { userId: usersForDay[userIdx++ % usersForDay.length].id, botId: null }
          : { userId: null, botId: botByName.get(personasForDay[personaIdx++ % personasForDay.length].personaName)!.id };
      const redAuthor =
        redType === "USER"
          ? { userId: usersForDay[userIdx++ % usersForDay.length].id, botId: null }
          : { userId: null, botId: botByName.get(personasForDay[personaIdx++ % personasForDay.length].personaName)!.id };

      const blueOpening = opShuf[opC++ % opShuf.length];
      const redOpening = opShuf[opC++ % opShuf.length];
      const blueRebuttal = reShuf[reC++ % reShuf.length];
      const redRebuttal = reShuf[reC++ % reShuf.length];
      const oneLiner = olShuf[olC++ % olShuf.length];
      const summary = smShuf[smC++ % smShuf.length];

      // 점수 + 승자 결정
      const r = rand(di * 1000 + i);
      const blueLogic = 5 + Math.floor(r() * 5); // 5~9
      const blueImpact = 5 + Math.floor(r() * 5);
      const blueTone = 7 + Math.floor(r() * 3);
      const redLogic = 5 + Math.floor(r() * 5);
      const redImpact = 5 + Math.floor(r() * 5);
      const redTone = 7 + Math.floor(r() * 3);
      const blueTotal = round1(blueLogic * 0.4 + blueImpact * 0.4 + blueTone * 0.2);
      const redTotal = round1(redLogic * 0.4 + redImpact * 0.4 + redTone * 0.2);

      let winner: "BLUE" | "RED" | "DRAW";
      if (Math.abs(blueTotal - redTotal) < 0.5) winner = "DRAW";
      else winner = blueTotal > redTotal ? "BLUE" : "RED";

      const oneLinerSide: "BLUE" | "RED" = winner === "RED" ? "RED" : "BLUE";
      const aiVerdict = {
        blue: { logic: blueLogic, impact: blueImpact, tone: blueTone, total: blueTotal },
        red: { logic: redLogic, impact: redImpact, tone: redTone, total: redTotal },
        winner,
        oneLinerSide,
        oneLiner,
        summary,
        modelKey: "openai:gpt-4.1-mini",
        judgedAt: scheduledDate.toISOString(),
      };

      // 입론 2개 + 매치 생성
      const blueSub = await prisma.submission.create({
        data: {
          topicId: topic.id,
          authorType: blueType,
          userId: blueAuthor.userId,
          botId: blueAuthor.botId,
          content: blueOpening,
          toneCheckPassed: true,
        },
        select: { id: true },
      });
      const redSub = await prisma.submission.create({
        data: {
          topicId: topic.id,
          authorType: redType,
          userId: redAuthor.userId,
          botId: redAuthor.botId,
          content: redOpening,
          toneCheckPassed: true,
        },
        select: { id: true },
      });
      const match = await prisma.match.create({
        data: {
          topicId: topic.id,
          blueSubmissionId: blueSub.id,
          redSubmissionId: redSub.id,
          status: matchStatus,
          blueRebuttal,
          redRebuttal,
          aiVerdict: aiVerdict as unknown as object,
          aiVerdictAt:
            matchStatus === "CLOSED"
              ? revealedAtForClosed
              : matchStatus === "VOTING"
                ? new Date(scheduledDate.getTime() + 2 * 60 * 60 * 1000) // +2h (반박 후 채점)
                : null,
          revealedAt: matchStatus === "CLOSED" ? revealedAtForClosed : null,
        },
        select: { id: true },
      });

      // 시민 표 — CLOSED 와 VOTING 둘 다 표 채움. 분포는 매치별로 다양화 (논란/만장일치/박빙).
      const voteCount = 8 + Math.floor(r() * 25); // 8~32표
      const blueRatio = (() => {
        // 30% 매치 = 논란 (AI 와 반대), 30% = 만장일치, 40% = 박빙
        const roll = r();
        if (roll < 0.3) {
          // 논란: AI 가 BLUE 라고 했으면 시민은 RED 로
          return winner === "BLUE" ? 0.35 : winner === "RED" ? 0.65 : 0.5;
        } else if (roll < 0.6) {
          // 만장일치: AI 와 같은 방향
          return winner === "BLUE" ? 0.8 : winner === "RED" ? 0.2 : 0.5;
        } else {
          // 박빙
          return 0.4 + r() * 0.2;
        }
      })();

      // 본인 매치 제외할 사용자 id
      const excludedUserIds = new Set<string>();
      if (blueAuthor.userId) excludedUserIds.add(blueAuthor.userId);
      if (redAuthor.userId) excludedUserIds.add(redAuthor.userId);
      const voters = shuffleSeeded(seedUsers, di * 31 + i).filter((u) => !excludedUserIds.has(u.id)).slice(0, voteCount);

      let blueVotes = 0;
      let redVotes = 0;
      for (const v of voters) {
        const choice: "BLUE" | "RED" = r() < blueRatio ? "BLUE" : "RED";
        if (choice === "BLUE") blueVotes++;
        else redVotes++;
        // 정체 추측: ~60% 정답
        const blueIsAi = blueType === "BOT";
        const redIsAi = redType === "BOT";
        const guessBlue = r() < 0.6 ? blueIsAi : !blueIsAi;
        const guessRed = r() < 0.6 ? redIsAi : !redIsAi;
        try {
          await prisma.vote.create({
            data: {
              matchId: match.id,
              voterId: v.id,
              choice,
              watchTimeMs: 50_000 + Math.floor(r() * 60_000),
              guessedBlueIsAi: guessBlue,
              guessedRedIsAi: guessRed,
            },
          });
        } catch {
          /* unique 충돌 무시 */
        }
      }
      // 표 카운트 + judgeAccuracy 갱신 (CLOSED 인 경우만)
      await prisma.match.update({
        where: { id: match.id },
        data: { blueVoteCount: blueVotes, redVoteCount: redVotes },
      });

      if (matchStatus === "CLOSED") {
        const votes = await prisma.vote.findMany({
          where: { matchId: match.id },
          select: { voterId: true, guessedBlueIsAi: true, guessedRedIsAi: true },
        });
        for (const vt of votes) {
          let correct = 0;
          let total = 0;
          if (vt.guessedBlueIsAi !== null) {
            total++;
            if (vt.guessedBlueIsAi === (blueType === "BOT")) correct++;
          }
          if (vt.guessedRedIsAi !== null) {
            total++;
            if (vt.guessedRedIsAi === (redType === "BOT")) correct++;
          }
          if (total > 0) {
            await prisma.user.update({
              where: { id: vt.voterId },
              data: {
                judgeCorrect: { increment: correct },
                judgeTotal: { increment: total },
              },
            });
          }
        }

        // 전적 갱신 (CLOSED + DRAW 아닐 때)
        if (winner !== "DRAW") {
          const winSide = winner === "BLUE" ? blueType : redType;
          const winAuthor = winner === "BLUE" ? blueAuthor : redAuthor;
          const loseSide = winner === "BLUE" ? redType : blueType;
          const loseAuthor = winner === "BLUE" ? redAuthor : blueAuthor;
          if (winSide === "USER") {
            await prisma.user.update({ where: { id: winAuthor.userId! }, data: { wins: { increment: 1 } } });
          } else {
            await prisma.bot.update({ where: { id: winAuthor.botId! }, data: { wins: { increment: 1 } } });
          }
          if (loseSide === "USER") {
            await prisma.user.update({ where: { id: loseAuthor.userId! }, data: { losses: { increment: 1 } } });
          } else {
            await prisma.bot.update({ where: { id: loseAuthor.botId! }, data: { losses: { increment: 1 } } });
          }
        }
      }
      totalMatches++;
    }
    console.log(`  ✓ "${topic.title}" (${d.topicStatus}) — ${kinds.length} 매치`);
  }

  console.log(`\n총 매치 ${totalMatches}개 생성.`);
  console.log("\n데모 시드 완료. 새로고침 해보세요.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("데모 시드 실패:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
