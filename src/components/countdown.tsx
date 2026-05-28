"use client";

import { useEffect, useState } from "react";

interface Props {
  /** ISO timestamp (UTC). 다음 매치 시작 시각. */
  targetIso: string;
  className?: string;
}

/** D-H-M-S 카운트다운. 0 도달 시 "지금 진행 중" 표시. */
export function Countdown({ targetIso, className }: Props) {
  const [remainMs, setRemainMs] = useState<number | null>(null);

  useEffect(() => {
    const target = new Date(targetIso).getTime();
    const update = () => setRemainMs(target - Date.now());
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  if (remainMs === null) {
    return <span className={className}>—</span>;
  }
  if (remainMs <= 0) {
    return (
      <span className={`${className ?? ""} text-rose-400 font-bold`}>
        지금 진행 중
      </span>
    );
  }

  const sec = Math.floor(remainMs / 1000);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  return (
    <span className={`${className ?? ""} font-mono tabular-nums`}>
      {days > 0 ? `${days}일 ` : ""}
      {pad(hours)}:{pad(minutes)}:{pad(seconds)}
    </span>
  );
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}
