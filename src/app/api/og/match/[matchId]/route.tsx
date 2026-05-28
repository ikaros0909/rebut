import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";

// REBUT 결과 카드 v2 — 1080x1080.
// 변경점 (v1 → v2):
//   - 시민 평가 결과 통합 표시
//   - AI vs 시민 의견 불일치 시 "🔥 논란" 배지
//   - 만장일치(AI=시민)면 "만장일치 KO" 배지
//
// Satori 제약: 모든 다자식 div 는 `display: flex` 명시.

export const dynamic = "force-dynamic";

const SIZE = 1080;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const { matchId } = await params;

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      topic: { select: { title: true } },
      blueSubmission: {
        select: { authorType: true, bot: { select: { personaName: true } } },
      },
      redSubmission: {
        select: { authorType: true, bot: { select: { personaName: true } } },
      },
    },
  });

  if (!match) return new Response("Not found", { status: 404 });
  if (!match.revealedAt) {
    return new Response("아직 정체가 공개되지 않은 매치입니다.", { status: 403 });
  }

  const verdict = match.aiVerdict as unknown as AiVerdict | null;

  // AI 결과
  const aiWinner = verdict?.winner ?? "DRAW";
  const aiWinnerLabel = aiWinner === "DRAW" ? "DRAW" : aiWinner === "BLUE" ? "청" : "홍";

  // 시민 결과
  const totalVotes = match.blueVoteCount + match.redVoteCount;
  const civicWinner: "BLUE" | "RED" | "DRAW" | null =
    totalVotes === 0
      ? null
      : match.blueVoteCount === match.redVoteCount
        ? "DRAW"
        : match.blueVoteCount > match.redVoteCount
          ? "BLUE"
          : "RED";
  const civicLabel = civicWinner === null ? "—" : civicWinner === "DRAW" ? "동률" : civicWinner === "BLUE" ? "청" : "홍";
  const bluePct = totalVotes ? Math.round((match.blueVoteCount / totalVotes) * 100) : 0;
  const redPct = totalVotes ? 100 - bluePct : 0;

  const disagreement = verdict && civicWinner && aiWinner !== civicWinner;
  const unanimous = verdict && civicWinner && aiWinner === civicWinner && totalVotes > 0;

  const blueId = identityLabel(match.blueSubmission);
  const redId = identityLabel(match.redSubmission);
  const oneLiner = verdict?.oneLiner ?? match.topic.title;
  const oneLinerWho =
    verdict?.oneLinerSide === "BLUE" ? blueId : verdict?.oneLinerSide === "RED" ? redId : "";
  const oneLinerLabel = oneLinerWho ? `오늘의 한 줄 — ${oneLinerWho}` : "오늘의 한 줄";

  return new ImageResponse(
    (
      <div
        style={{
          width: SIZE,
          height: SIZE,
          display: "flex",
          flexDirection: "column",
          background: "#000",
          color: "#fff",
          padding: 56,
          fontFamily: '"Geist", sans-serif',
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ display: "flex", fontSize: 52, fontWeight: 900, letterSpacing: -2 }}>
            REBUT
          </div>
          <div style={{ display: "flex", fontSize: 22, color: "rgba(255,255,255,0.5)" }}>
            인간인가, AI인가
          </div>
        </div>

        {/* Topic */}
        <div
          style={{
            display: "flex",
            marginTop: 32,
            fontSize: 40,
            fontWeight: 700,
            lineHeight: 1.25,
          }}
        >
          {match.topic.title}
        </div>

        {/* Disagreement / Unanimous badge */}
        {disagreement && (
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 20,
              padding: "8px 18px",
              borderRadius: 999,
              background: "rgba(250, 204, 21, 0.12)",
              border: "2px solid rgba(250, 204, 21, 0.6)",
              color: "#facc15",
              fontSize: 24,
              fontWeight: 800,
            }}
          >
            🔥 AI vs 시민 의견 불일치 — 논란
          </div>
        )}
        {unanimous && (
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 20,
              padding: "8px 18px",
              borderRadius: 999,
              background: "rgba(34, 197, 94, 0.12)",
              border: "2px solid rgba(34, 197, 94, 0.6)",
              color: "#4ade80",
              fontSize: 24,
              fontWeight: 800,
            }}
          >
            ⚡ 만장일치 KO
          </div>
        )}

        {/* Identities */}
        <div
          style={{
            display: "flex",
            marginTop: 36,
            justifyContent: "space-between",
            alignItems: "center",
            gap: 28,
          }}
        >
          <CornerCard
            color="#60a5fa"
            label="청코너"
            identity={blueId}
            score={verdict?.blue.total}
            isAiWinner={aiWinner === "BLUE"}
          />
          <div style={{ display: "flex", fontSize: 56, fontWeight: 900, color: "rgba(255,255,255,0.4)" }}>
            VS
          </div>
          <CornerCard
            color="#fb7185"
            label="홍코너"
            identity={redId}
            score={verdict?.red.total}
            isAiWinner={aiWinner === "RED"}
          />
        </div>

        {/* AI vs Civic 결과 */}
        <div
          style={{
            display: "flex",
            marginTop: 32,
            gap: 20,
          }}
        >
          <ResultBox
            label="🤖 AI 심판"
            winner={aiWinnerLabel}
            winnerColor={aiWinner === "BLUE" ? "#60a5fa" : aiWinner === "RED" ? "#fb7185" : "#e5e5e5"}
            detail={verdict ? `청 ${verdict.blue.total} · 홍 ${verdict.red.total}` : "—"}
          />
          <ResultBox
            label="👥 시민 평가"
            winner={civicLabel}
            winnerColor={civicWinner === "BLUE" ? "#60a5fa" : civicWinner === "RED" ? "#fb7185" : "#e5e5e5"}
            detail={totalVotes === 0 ? "표 없음" : `청 ${bluePct}% · 홍 ${redPct}% (${totalVotes}표)`}
          />
        </div>

        {/* OneLiner */}
        <div
          style={{
            display: "flex",
            marginTop: "auto",
            flexDirection: "column",
            padding: 24,
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.15)",
            borderRadius: 20,
          }}
        >
          <div style={{ display: "flex", fontSize: 20, color: "rgba(255,255,255,0.5)", marginBottom: 10 }}>
            {oneLinerLabel}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 30,
              fontWeight: 700,
              lineHeight: 1.35,
              wordBreak: "keep-all",
            }}
          >
            {`“${oneLiner}”`}
          </div>
        </div>
      </div>
    ),
    { width: SIZE, height: SIZE },
  );
}

function identityLabel(sub: { authorType: string; bot: { personaName: string } | null }): string {
  if (sub.authorType === "BOT") return `🤖 ${sub.bot?.personaName ?? "봇"}`;
  return "👤 사용자";
}

function CornerCard({
  color,
  label,
  identity,
  score,
  isAiWinner,
}: {
  color: string;
  label: string;
  identity: string;
  score?: number;
  isAiWinner?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        flex: 1,
        flexDirection: "column",
        alignItems: "center",
        padding: 26,
        borderRadius: 20,
        border: `3px solid ${isAiWinner ? color : "rgba(255,255,255,0.15)"}`,
        background: isAiWinner ? `${color}11` : "rgba(255,255,255,0.04)",
      }}
    >
      <div style={{ display: "flex", fontSize: 18, color: "rgba(255,255,255,0.5)", textTransform: "uppercase" }}>
        {label}
      </div>
      <div style={{ display: "flex", fontSize: 32, fontWeight: 800, marginTop: 10, textAlign: "center" }}>
        {identity}
      </div>
      {score !== undefined && (
        <div style={{ display: "flex", fontSize: 48, fontWeight: 900, color, marginTop: 6 }}>
          {score.toFixed(1)}
        </div>
      )}
    </div>
  );
}

function ResultBox({
  label,
  winner,
  winnerColor,
  detail,
}: {
  label: string;
  winner: string;
  winnerColor: string;
  detail: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        flex: 1,
        flexDirection: "column",
        padding: 18,
        borderRadius: 16,
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      <div style={{ display: "flex", fontSize: 18, color: "rgba(255,255,255,0.55)" }}>{label}</div>
      <div
        style={{
          display: "flex",
          fontSize: 44,
          fontWeight: 900,
          color: winnerColor,
          marginTop: 4,
        }}
      >
        {winner}
      </div>
      <div style={{ display: "flex", fontSize: 16, color: "rgba(255,255,255,0.55)", marginTop: 2 }}>
        {detail}
      </div>
    </div>
  );
}
