import React, { useState } from "react";
import { BarChart3, Plus, Trash2, X } from "lucide-react";
import type { PollData } from "../../types.ts";

interface PollCreatorModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePoll: (poll: PollData) => void;
}

export const PollCreatorModal: React.FC<PollCreatorModalProps> = ({
  open,
  onClose,
  onCreatePoll,
}) => {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);

  if (!open) return null;

  const validOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit = question.trim().length >= 2 && validOptions.length >= 2;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const pollId = `poll_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    onCreatePoll({
      id: pollId,
      question: question.trim(),
      allowMultiple,
      options: validOptions.map((text, idx) => ({
        id: `${pollId}_opt_${idx}`,
        text,
        votes: [],
      })),
    });
    setQuestion("");
    setOptions(["", ""]);
    setAllowMultiple(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[430px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[var(--accent-teal)]" />
            <h3 className="text-[16px] font-extrabold">Krijo Sondazh / Votim</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Pyetja e sondazhit
            </label>
            <input
              type="text"
              autoFocus
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="p.sh. Kur takohemi sot?"
              maxLength={200}
              required
              className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Opsionet ({validOptions.length}/6)
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = e.target.value;
                    setOptions(next);
                  }}
                  placeholder={`Opsioni ${idx + 1}`}
                  maxLength={100}
                  className="flex-1 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    aria-label="Hiq opsionin"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}

            {options.length < 6 && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ""])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--border-color)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Shto opsion tjetër
              </button>
            )}
          </div>

          <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2.5 text-xs font-semibold cursor-pointer">
            <span>Lejo votimin për disa opsione</span>
            <input
              type="checkbox"
              checked={allowMultiple}
              onChange={(e) => setAllowMultiple(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-green)]"
            />
          </label>

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full min-h-[44px] rounded-xl bg-[var(--accent-green)] px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            Dërgo Sondazhin
          </button>
        </form>
      </div>
    </div>
  );
};
