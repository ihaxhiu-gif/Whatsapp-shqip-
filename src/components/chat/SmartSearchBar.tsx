import React, { useState } from "react";
import { Calendar, ChevronDown, ChevronUp, Filter, Search, User, X } from "lucide-react";
import type { DirectoryUser } from "../../types.ts";

interface SmartSearchBarProps {
  query: string;
  senderUsername: string;
  dateFrom: string;
  dateTo: string;
  participants: string[];
  directoryUsers: DirectoryUser[];
  matchCount: number;
  activeMatchIdx: number;
  onQueryChange: (val: string) => void;
  onSenderChange: (val: string) => void;
  onDateFromChange: (val: string) => void;
  onDateToChange: (val: string) => void;
  onPrevMatch: () => void;
  onNextMatch: () => void;
  onClose: () => void;
}

export const SmartSearchBar: React.FC<SmartSearchBarProps> = ({
  query,
  senderUsername,
  dateFrom,
  dateTo,
  participants,
  directoryUsers,
  matchCount,
  activeMatchIdx,
  onQueryChange,
  onSenderChange,
  onDateFromChange,
  onDateToChange,
  onPrevMatch,
  onNextMatch,
  onClose,
}) => {
  const [showFilters, setShowFilters] = useState(
    Boolean(senderUsername || dateFrom || dateTo)
  );

  const hasActiveFilters = Boolean(query.trim() || senderUsername || dateFrom || dateTo);

  const participantOptions = participants
    .filter((p) => p !== "@developer")
    .map((uname) => {
      const u = directoryUsers.find((d) => d.username === uname);
      return {
        username: uname,
        label: u ? `${u.name} (${u.username})` : uname,
      };
    });

  return (
    <div className="border-b border-[var(--border-color)] bg-[var(--bg-panel)] px-3 py-2 space-y-2">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="flex min-h-[38px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Kërko sipas fjalëve, datës ose personit..."
            className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          {hasActiveFilters && (
            <span className="shrink-0 text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
              {matchCount > 0 ? activeMatchIdx + 1 : 0} / {matchCount}
            </span>
          )}
        </div>

        <button
          type="button"
          title="Filtra inteligjentë (data & personi)"
          onClick={() => setShowFilters((s) => !s)}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
            showFilters || senderUsername || dateFrom || dateTo
              ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
              : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          }`}
        >
          <Filter className="h-4 w-4" />
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            disabled={matchCount === 0}
            title="Përputhja e mëparshme"
            onClick={onPrevMatch}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={matchCount === 0}
            title="Përputhja tjetër"
            onClick={onNextMatch}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Mbyll kërkimin"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showFilters && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5 text-xs">
          <label className="flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1.5">
            <User className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" />
            <select
              value={senderUsername}
              onChange={(e) => onSenderChange(e.target.value)}
              className="w-full bg-transparent text-[var(--text-primary)] outline-none"
            >
              <option value="">Të gjithë dërguesit</option>
              {participantOptions.map((opt) => (
                <option key={opt.username} value={opt.username}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" />
            <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">Nga:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => onDateFromChange(e.target.value)}
              className="w-full bg-transparent text-[var(--text-primary)] outline-none tabular-nums"
            />
          </label>

          <div className="flex items-center gap-1.5">
            <label className="flex flex-1 items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" />
              <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">Deri:</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => onDateToChange(e.target.value)}
                className="w-full bg-transparent text-[var(--text-primary)] outline-none tabular-nums"
              />
            </label>
            {(senderUsername || dateFrom || dateTo || query) && (
              <button
                type="button"
                onClick={() => {
                  onQueryChange("");
                  onSenderChange("");
                  onDateFromChange("");
                  onDateToChange("");
                }}
                className="shrink-0 rounded-lg border border-[var(--border-color)] px-2 py-1.5 text-[11px] font-semibold text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                Pastro
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
