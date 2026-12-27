import { Keyboard, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { GeminiSettings } from '../types/music';
import { sanitizeModelName } from '../utils/persistence';

interface SettingsModalProps {
  open: boolean;
  gemini: GeminiSettings;
  onUpdateGemini: (next: GeminiSettings) => void;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', desc: 'Play / Pause' },
  { key: '/', desc: 'Focus Search catalog' },
  { key: 'r', desc: 'Cycle Repeat (NONE / ALL / ONE)' },
  { key: 'm', desc: 'Mute / Unmute (restores previous level)' },
  { key: 'l / Shift + →', desc: 'Seek forward +10s' },
  { key: 'h / Shift + ←', desc: 'Seek backward -10s' },
  { key: 'Shift + l', desc: 'Fine seek forward +1s' },
  { key: 'Shift + h', desc: 'Fine seek backward -1s' },
  { key: 'Esc', desc: 'Close modal/drawer or exit fullscreen' },
  { key: 'Prev button', desc: 'Restarts track at 0:00 if > 5s played' },
];

/**
 * Settings dialog for optional browser-only Gemini API enhancement and shortcut reference.
 */
export function SettingsModal({ open, gemini, onUpdateGemini, onClose }: SettingsModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    return () => {
      prevFocusRef.current?.focus?.();
      prevFocusRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="VibeArc Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="va-glass w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d16]/95 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-base font-bold text-white">
            Settings &amp; Shortcuts
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="va-scroll max-h-[75vh] space-y-5 overflow-y-auto px-5 py-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4" style={{ color: 'var(--va-accent)' }} />
                <span className="text-sm font-semibold text-white">
                  Optional Gemini AI Enhancement
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={gemini.enabled}
                aria-label="Enable Gemini AI enhancement"
                onClick={() => onUpdateGemini({ ...gemini, enabled: !gemini.enabled })}
                className={`relative h-5 w-9 rounded-full transition ${
                  gemini.enabled ? '' : 'bg-zinc-700'
                }`}
                style={gemini.enabled ? { background: 'var(--va-accent)' } : undefined}
              >
                <span
                  className={`absolute left-0 top-[3px] h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                    gemini.enabled ? 'translate-x-[19px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">
              VibeArc runs 100% locally with zero API key required. If you opt in with your own
              Gemini API key, Vibe-Arc Composer calls the Gemini REST endpoint directly from your
              browser and gracefully falls back to the local NLP scorer on any error or timeout.
            </p>

            <form
              onSubmit={(e) => e.preventDefault()}
              className="mt-3 space-y-2.5"
            >
              <input
                type="text"
                name="username"
                autoComplete="username"
                value="vibearc-local-gemini"
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="va-gemini-key"
                    className="text-[11px] font-medium text-zinc-300"
                  >
                    API Key (localStorage only, never logged)
                  </label>
                  {gemini.apiKey && (
                    <button
                      type="button"
                      onClick={() => onUpdateGemini({ ...gemini, enabled: false, apiKey: '' })}
                      className="flex items-center gap-1 text-[10px] text-rose-300 hover:text-rose-200"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear key
                    </button>
                  )}
                </div>
                <input
                  id="va-gemini-key"
                  type="password"
                  autoComplete="new-password"
                  value={gemini.apiKey}
                  onChange={(e) => onUpdateGemini({ ...gemini, apiKey: e.target.value })}
                  placeholder="AIza..."
                  className="h-9 w-full rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="va-gemini-model"
                  className="mb-1 block text-[11px] font-medium text-zinc-300"
                >
                  Model Name
                </label>
                <input
                  id="va-gemini-model"
                  type="text"
                  value={gemini.model}
                  onChange={(e) => onUpdateGemini({ ...gemini, model: e.target.value })}
                  onBlur={() =>
                    onUpdateGemini({ ...gemini, model: sanitizeModelName(gemini.model) })
                  }
                  placeholder="gemini-2.5-flash"
                  className="font-mono-tech h-9 w-full rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white focus:border-white/25 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-300/90">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Zero backend proxy — requests stay strictly between your browser and Google.</span>
              </div>
            </form>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-white">
              <Keyboard className="h-4 w-4 text-zinc-400" />
              <span>Keyboard Shortcuts</span>
            </div>
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
              {SHORTCUTS.map((s) => (
                <div key={s.key} className="flex items-center justify-between px-3.5 py-2 text-xs">
                  <span className="text-zinc-300">{s.desc}</span>
                  <kbd className="font-mono-tech rounded border border-white/15 bg-white/[0.07] px-2 py-0.5 text-[10px] text-zinc-100">
                    {s.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
