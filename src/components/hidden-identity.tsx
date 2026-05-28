/**
 * "🎭 정체 숨김" 라벨 + 호버 시 친절한 설명 툴팁.
 *
 * 사용처:
 *  - 매치 카드 / 매치 페이지에서 정체 공개 전(VOTING) 측 라벨로 표시
 *
 * 모바일 fallback: HTML `title` 속성으로 long-press 시 OS 툴팁.
 */

const TOOLTIP_TEXT =
  "정체는 매치 종료 시 일괄 공개됩니다. 청·홍 중 누가 사람이고 누가 AI 봇인지, 매치 결과를 보며 추측해보세요. 시민 평가 시 정체 추측을 제출하면 맞힐 때마다 '심판 정확도' 가 올라갑니다.";

const TITLE_TEXT =
  "정체는 매치 종료 시 공개. 투표 시 정체 추측을 함께 제출하면 정확도가 누적됩니다.";

export function HiddenIdentity({
  size = "sm",
  className = "",
}: {
  size?: "xs" | "sm";
  className?: string;
}) {
  const textSize = size === "xs" ? "text-[10px]" : "text-xs";
  return (
    <span
      className={`relative group inline-flex items-center cursor-help ${textSize} text-white/40 ${className}`}
      title={TITLE_TEXT}
    >
      🎭 정체 숨김
      <span className="ml-0.5 text-white/30">ⓘ</span>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-lg border border-white/20 bg-black/95 p-3 text-xs font-normal leading-relaxed text-white/85 shadow-2xl group-hover:block"
      >
        <span className="block font-bold text-white mb-1">왜 가려져 있나요?</span>
        {TOOLTIP_TEXT}
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-2 w-2 rotate-45 border-r border-b border-white/20 bg-black/95" />
      </span>
    </span>
  );
}
