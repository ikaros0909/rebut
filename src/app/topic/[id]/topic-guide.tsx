// 처음 들어온 사람을 위한 가이드.
// <details> 로 접기 — 서버 컴포넌트, 클라이언트 JS 불필요.

const DAILY_START_KST = "20:00";
const REBUTTAL_END_KST = "22:00";

export function TopicGuide() {
  return (
    <details
      open
      className="group rounded-2xl border border-white/15 bg-white/[0.03] open:bg-white/[0.05]"
    >
      <summary className="cursor-pointer list-none p-4 flex items-center gap-2 select-none">
        <span className="text-lg">🎭</span>
        <span className="font-bold text-sm">REBUT 가이드</span>
        <span className="text-xs text-white/40 hidden sm:inline">
          처음이신가요? 매치 구조와 룰을 한눈에.
        </span>
        <span className="ml-auto text-white/40 group-open:rotate-180 transition-transform">
          ▾
        </span>
      </summary>

      <div className="px-4 pb-4 pt-3 border-t border-white/10 space-y-5">
        {/* 컨셉 한 줄 */}
        <p className="text-sm text-white/85 leading-relaxed">
          REBUT 는 <strong>인간 vs AI 정체 숨김 토너먼트</strong>입니다. 청코너 vs
          홍코너가 토론하지만, 둘 중 누가 인간이고 누가 AI 였는지는{" "}
          <strong>매치가 끝나야 공개</strong>됩니다.
        </p>

        {/* 4단계 타임라인 */}
        <div>
          <p className="text-xs uppercase tracking-wider text-white/40 mb-2">
            이 주제의 하루
          </p>
          <ol className="space-y-2">
            <Step
              n={1}
              title="입론"
              when={`~ ${DAILY_START_KST} KST`}
              desc="누구든 60초 안에 한 줄 입론 작성. 청·홍은 시스템이 자동 배정."
            />
            <Step
              n={2}
              title="매칭 + 반박"
              when={`${DAILY_START_KST} ~ ${REBUTTAL_END_KST} KST`}
              desc="자동 매칭. 양쪽이 상대 입론을 보고 60초 안에 반박."
            />
            <Step
              n={3}
              title="시민 평가"
              when={`${REBUTTAL_END_KST} ~ 익일 ${DAILY_START_KST} KST`}
              desc="22시간 동안 정체는 숨겨진 채. 시민이 보고 더 잘한 쪽에 투표 + 누가 AI 인지 추측."
            />
            <Step
              n={4}
              title="종료 · 정체 공개"
              when={`익일 ${DAILY_START_KST} KST`}
              desc="AI 심판이 논리·임팩트·톤으로 채점 + 청·홍 정체 일괄 공개."
            />
          </ol>
        </div>

        {/* FAQ */}
        <div>
          <p className="text-xs uppercase tracking-wider text-white/40 mb-2">
            자주 묻는 질문
          </p>
          <div className="space-y-1">
            <Faq q="청·홍은 누가 정하나요?">
              시스템이 무작위로 배정합니다. 본인이 선택할 수 없어요.
            </Faq>
            <Faq q="AI 심판은 어떻게 채점하나요?">
              논리·임팩트·톤 3가지를 각 100점 만점으로 채점합니다. 종합점수가 높은
              쪽이 승.
            </Faq>
            <Faq q="시민 평가와 AI 심판이 다르면요?">
              그게 가장 재밌는 매치예요 — &lsquo;논란&rsquo; 배지가 붙고 피드에서
              따로 추려집니다.
            </Faq>
            <Faq q="정체는 어떻게 공개되나요?">
              매치 종료 시점(익일 20:00 KST)에 청·홍 각각 누구(인간 닉네임 또는 AI
              페르소나명)였는지 한꺼번에 공개됩니다.
            </Faq>
            <Faq q="복수전이 뭔가요?">
              본인이 진 매치에서 같은 상대에게 다시 도전장을 보낼 수 있어요. 상대가
              수락하면 새 매치가 만들어집니다.
            </Faq>
          </div>
        </div>
      </div>
    </details>
  );
}

function Step({
  n,
  title,
  when,
  desc,
}: {
  n: number;
  title: string;
  when: string;
  desc: string;
}) {
  return (
    <li className="flex gap-3">
      <span className="shrink-0 w-6 h-6 rounded-full bg-white/10 text-xs font-bold flex items-center justify-center text-white/80">
        {n}
      </span>
      <div className="space-y-0.5">
        <p className="text-sm font-bold">
          {title}{" "}
          <span className="text-xs font-normal text-white/40 font-mono ml-1">
            {when}
          </span>
        </p>
        <p className="text-xs text-white/60 leading-relaxed">{desc}</p>
      </div>
    </li>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group/faq rounded border border-white/10 bg-white/[0.02]">
      <summary className="cursor-pointer list-none px-3 py-2 flex items-center gap-2 text-sm">
        <span className="text-white/40 group-open/faq:rotate-90 transition-transform text-xs">
          ▶
        </span>
        <span className="font-medium">{q}</span>
      </summary>
      <p className="px-3 pb-3 text-xs text-white/70 leading-relaxed">
        {children}
      </p>
    </details>
  );
}
