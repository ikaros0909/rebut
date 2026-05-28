import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";
import type { AiVerdict } from "@/lib/ai/judge";

// REBUT 결과 카드 — 1080x1080 (인스타·SNS 1:1 최적).
// Satori 제약: 다자식 div 는 explicit `display: flex` 필요. 모든 div 에 명시.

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
        select: {
          authorType: true,
          bot: { select: { personaName: true } },
        },
      },
      redSubmission: {
        select: {
          authorType: true,
          bot: { select: { personaName: true } },
        },
      },
    },
  });

  if (!match) {
    return new Response("Not found", { status: 404 });
  }
  if (!match.revealedAt) {
    return new Response("아직 정체가 공개되지 않은 매치입니다.", { status: 403 });
  }

  const verdict = match.aiVerdict as unknown as AiVerdict | null;
  const winnerLabel =
    verdict?.winner === "DRAW" ? "DRAW" : verdict?.winner === "BLUE" ? "청 승" : "홍 승";
  const winnerAccent =
    verdict?.winner === "BLUE" ? "#60a5fa" : verdict?.winner === "RED" ? "#fb7185" : "#e5e5e5";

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
          padding: 64,
          fontFamily: '"Geist", sans-serif',
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ display: "flex", fontSize: 56, fontWeight: 900, letterSpacing: -2 }}>
            REBUT
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "rgba(255,255,255,0.5)" }}>
            인간인가, AI인가
          </div>
        </div>

        {/* Topic */}
        <div
          style={{
            display: "flex",
            marginTop: 48,
            fontSize: 44,
            fontWeight: 700,
            lineHeight: 1.25,
          }}
        >
          {match.topic.title}
        </div>

        {/* Identities */}
        <div
          style={{
            display: "flex",
            marginTop: 56,
            justifyContent: "space-between",
            alignItems: "center",
            gap: 32,
          }}
        >
          <CornerCard color="#60a5fa" label="청코너" identity={blueId} score={verdict?.blue.total} isWinner={verdict?.winner === "BLUE"} />
          <div style={{ display: "flex", fontSize: 64, fontWeight: 900, color: "rgba(255,255,255,0.4)" }}>
            VS
          </div>
          <CornerCard color="#fb7185" label="홍코너" identity={redId} score={verdict?.red.total} isWinner={verdict?.winner === "RED"} />
        </div>

        {/* Verdict */}
        <div
          style={{
            display: "flex",
            marginTop: 48,
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
          }}
        >
          <div style={{ display: "flex", fontSize: 28, color: "rgba(255,255,255,0.5)" }}>
            AI 심판 판정
          </div>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 900, color: winnerAccent, marginTop: 8 }}>
            {winnerLabel}
          </div>
        </div>

        {/* OneLiner */}
        <div
          style={{
            display: "flex",
            marginTop: "auto",
            flexDirection: "column",
            padding: 28,
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.15)",
            borderRadius: 24,
          }}
        >
          <div style={{ display: "flex", fontSize: 22, color: "rgba(255,255,255,0.5)", marginBottom: 12 }}>
            {oneLinerLabel}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 34,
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
  isWinner,
}: {
  color: string;
  label: string;
  identity: string;
  score?: number;
  isWinner?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        flex: 1,
        flexDirection: "column",
        alignItems: "center",
        padding: 32,
        borderRadius: 24,
        border: `3px solid ${isWinner ? color : "rgba(255,255,255,0.15)"}`,
        background: isWinner ? `${color}11` : "rgba(255,255,255,0.04)",
      }}
    >
      <div style={{ display: "flex", fontSize: 20, color: "rgba(255,255,255,0.5)", textTransform: "uppercase" }}>
        {label}
      </div>
      <div style={{ display: "flex", fontSize: 36, fontWeight: 800, marginTop: 12, textAlign: "center" }}>
        {identity}
      </div>
      {score !== undefined && (
        <div style={{ display: "flex", fontSize: 56, fontWeight: 900, color, marginTop: 8 }}>
          {score.toFixed(1)}
        </div>
      )}
    </div>
  );
}
