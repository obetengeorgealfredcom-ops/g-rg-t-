import { ShieldCheck } from 'lucide-react';

interface TrustBadgeProps {
  score: number;
  compact?: boolean;
}

export function TrustBadge({ score, compact = false }: TrustBadgeProps) {
  return (
    <span
      className="inline-flex items-center gap-1 bg-[#FFC700] text-[#111111] font-bold tabular-nums rounded-md px-2 py-0.5 text-xs leading-tight whitespace-nowrap shrink-0"
      title={`Trust Score: ${score} / 1000`}
    >
      <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
      <span>{score}</span>
      {!compact && <span className="font-semibold">Trust</span>}
    </span>
  );
}
