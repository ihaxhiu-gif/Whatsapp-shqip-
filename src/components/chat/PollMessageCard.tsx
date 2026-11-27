import React from "react";
import { BarChart3, Check } from "lucide-react";
import type { PollData } from "../../types.ts";

interface PollMessageCardProps {
  poll: PollData;
  myUsername: string;
  isDeveloper: boolean;
  onVote: (pollId: string, optionId: string) => void;
}

export const PollMessageCard: React.FC<PollMessageCardProps> = ({
  poll,
  myUsername,
  isDeveloper,
  onVote,
}) => {
  const totalVoters = new Set<string>();
  for (const opt of poll.options || []) {
    for (const v of opt.votes || []) {
      if (v && v !== "@developer") totalVoters.add(v);
    }
  }
  const totalVotes = (poll.options || []).reduce(
    (sum, opt) => sum + (opt.votes || []).filter((v) => v !== "@developer").length,
    0
  );

  return (
    <div
      className="min-w-[235px] max-w-[300px] space-y-2 py-0.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start gap-2">
        <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
        <div className="text-[13.5px] font-bold leading-snug text-[var(--text-primary)]">
          {poll.question}
        </div>
      </div>

      <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
        {poll.allowMultiple ? "Zgjidh një ose më shumë" : "Zgjidh një opsion"}
      </div>

      <div className="space-y-1.5">
        {(poll.options || []).map((opt) => {
          const cleanVotes = (opt.votes || []).filter((v) => v !== "@developer");
          const votedByMe = cleanVotes.includes(myUsername);
          const pct = totalVotes > 0 ? Math.round((cleanVotes.length / totalVotes) * 100) : 0;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={isDeveloper || Boolean(poll.closed)}
              onClick={() => onVote(poll.id, opt.id)}
              className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer disabled:cursor-default ${
                votedByMe
                  ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/10"
                  : "border-[var(--border-color)] bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10"
              }`}
            >
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--accent-teal)]/18 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
              <div className="relative flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      votedByMe
                        ? "border-[var(--accent-teal)] bg-[var(--accent-teal)] text-white"
                        : "border-[var(--text-muted)]/60"
                    }`}
                  >
                    {votedByMe && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span>{opt.text}</span>
                </span>
                <span className="shrink-0 text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                  {cleanVotes.length} ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="text-[10.5px] font-medium text-[var(--text-muted)] tabular-nums">
        {totalVoters.size} {totalVoters.size === 1 ? "votues" : "votues"}
      </div>
    </div>
  );
};
