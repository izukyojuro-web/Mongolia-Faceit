import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Clock } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { UI_TEXT } from '../i18n/translations';
import {
  playAcceptClickSound,
  playCountdownTickSound,
  unlockAudioContext,
} from '../lib/soundEffects';
import { LobbySlot } from '../types/platform';

interface ReadyCheckTimerProps {
  readyCheckEndsAt: number;
  serverOffsetMs: number;
  totalDurationMs?: number;
  maxPlayers?: number;
  slots: LobbySlot[];
  hasAccepted: boolean;
  onAccept: () => void;
}

export const ReadyCheckTimer: React.FC<ReadyCheckTimerProps> = ({
  readyCheckEndsAt,
  serverOffsetMs,
  totalDurationMs = 15_000,
  maxPlayers = 10,
  slots,
  hasAccepted,
  onAccept,
}) => {
  const { language } = usePlatform();
  const t = UI_TEXT[language];
  const isMn = language === 'mn';

  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, readyCheckEndsAt - (Date.now() + serverOffsetMs))
  );

  useEffect(() => {
    const update = () => {
      const serverNow = Date.now() + serverOffsetMs;
      setRemainingMs(Math.max(0, readyCheckEndsAt - serverNow));
    };
    update();
    const timer = window.setInterval(update, 80);
    return () => window.clearInterval(timer);
  }, [readyCheckEndsAt, serverOffsetMs]);

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    if (hasAccepted) {
      lastTickSecRef.current = null;
      return;
    }
    if (remainingSeconds >= 1 && remainingSeconds <= 5 && lastTickSecRef.current !== remainingSeconds) {
      lastTickSecRef.current = remainingSeconds;
      playCountdownTickSound(remainingSeconds <= 3);
    }
  }, [remainingSeconds, hasAccepted]);

  const progress = Math.max(0, Math.min(1, remainingMs / totalDurationMs));
  const readyCount = slots.filter((s) => s.ready).length;
  const pendingCount = Math.max(0, maxPlayers - readyCount);

  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const isUrgent = remainingSeconds <= 5 && !hasAccepted;
  const strokeColor = hasAccepted
    ? '#60d480'
    : isUrgent
    ? '#ff2b2b'
    : '#ff5500';

  const statusText = hasAccepted
    ? isMn
      ? `Зөвшөөрсөн — Үлдсэн ${pendingCount} тоглогчийг хүлээж байна`
      : `Accepted — Waiting for ${pendingCount} more`
    : isUrgent
    ? isMn
      ? 'Сүүлийн секундүүд — Яг одоо Зөвшөөрөх дарна уу!'
      : 'Final Seconds — Click Accept Now'
    : isMn
    ? 'Тоглолт олдлоо — Оролцоогоо баталгаажуулна уу'
    : 'Match Found — Confirm Participation';

  const readySubtext = isMn
    ? `Бүх ${maxPlayers} тоглогч хугацаа дуусахаас өмнө Зөвшөөрөх товч дарах ёстой. Хэрэв дутуу үлдвэл тоглолт эхлэхгүй ба дараагүй тоглогч лоббигоос автоматаар хасагдана.`
    : `All ${maxPlayers} players must click Accept before the countdown hits 0s. If anyone fails to accept, the match will not start and unready players are automatically kicked.`;

  return (
    <section
      aria-live="polite"
      className="surface-panel relative overflow-hidden border-[#ff5500]/55 p-6 shadow-[0_4px_24px_rgba(255,85,0,0.1)]"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Circular SVG Radial Countdown + Status */}
        <div className="flex items-center gap-5">
          <div className="relative w-28 h-28 shrink-0 flex items-center justify-center rounded-full bg-[#0b0b0d] border border-[#26262b]">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 108 108" aria-hidden="true">
              <circle
                cx="54"
                cy="54"
                r={radius}
                fill="none"
                stroke="#26262b"
                strokeWidth="7"
              />
              <circle
                cx="54"
                cy="54"
                r={radius}
                fill="none"
                stroke={strokeColor}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-100 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={`text-3xl font-bold font-mono-tabular leading-none ${
                  hasAccepted
                    ? 'text-[#60d480]'
                    : isUrgent
                    ? 'text-[#ff2b2b]'
                    : 'text-[#f8fafc]'
                }`}
              >
                {remainingSeconds}s
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#94a3b8] mt-1 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>{t.leftLabel}</span>
              </span>
            </div>
          </div>

          <div className="space-y-2 min-w-0">
            <div className="text-overline text-[#ff5500]">{statusText}</div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#f8fafc] leading-none">
              {t.readyCheckTitle} ·{' '}
              <span className="font-mono-tabular">
                {readyCount}/{maxPlayers}
              </span>
            </h3>
            <p className="text-xs text-[#94a3b8] leading-relaxed max-w-lg">{readySubtext}</p>
          </div>
        </div>

        {/* Right: Primary Accept Button */}
        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          <button
            type="button"
            disabled={hasAccepted}
            onClick={() => {
              unlockAudioContext();
              playAcceptClickSound();
              onAccept();
            }}
            className={`px-8 py-4 rounded-xl font-display text-sm font-bold tracking-wider transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
              hasAccepted
                ? 'bg-[#60d480]/12 border border-[#60d480]/40 text-[#60d480] cursor-default'
                : 'cta-primary bg-[#ff5500] hover:bg-[#ff6a1f] text-white cursor-pointer'
            }`}
          >
            {hasAccepted ? (
              <>
                <Check className="w-4 h-4" />
                <span>{t.accepted}</span>
              </>
            ) : (
              <span>{t.acceptMatch}</span>
            )}
          </button>
        </div>
      </div>

      {/* Individual Readiness Segments */}
      <div className="mt-5 pt-4 border-t border-[#26262b] space-y-2">
        <div className="flex items-center justify-between text-xs text-[#94a3b8]">
          <span>
            {isMn
              ? `Лобби бэлэн байдал (${maxPlayers} тоглогч)`
              : `Lobby Readiness Slots (${maxPlayers} Required)`}
          </span>
          <span className="font-mono-tabular text-[#f8fafc]">
            {isMn
              ? `${readyCount} Зөвшөөрсөн · ${Math.max(0, slots.length - readyCount)} Хүлээгдэж буй`
              : `${readyCount} Accepted · ${Math.max(0, slots.length - readyCount)} Pending`}
          </span>
        </div>
        <div
          className={`grid gap-1.5 ${maxPlayers === 4 ? 'grid-cols-4' : 'grid-cols-10'}`}
          role="group"
          aria-label={`${maxPlayers} player readiness`}
        >
          {Array.from({ length: maxPlayers }).map((_, i) => {
            const slot = slots[i];
            const isReady = Boolean(slot?.ready);
            return (
              <div
                key={slot?.playerId ?? i}
                title={
                  slot
                    ? `${slot.username}: ${
                        isReady ? (isMn ? 'Бэлэн' : 'Accepted') : isMn ? 'Хүлээж буй' : 'Pending'
                      }`
                    : isMn
                    ? 'Хоосон'
                    : 'Empty'
                }
                className={`h-2.5 rounded transition-colors ${
                  isReady
                    ? 'bg-[#60d480]'
                    : slot
                    ? 'bg-[#ff5500]/35 border border-[#ff5500]/65'
                    : 'bg-[#0b0b0d] border border-[#26262b]'
                }`}
              />
            );
          })}
        </div>
        {!hasAccepted && isUrgent && (
          <div className="flex items-center gap-1.5 text-xs text-red-300 pt-1">
            <AlertTriangle className="w-3.5 h-3.5 text-[#ff2b2b] shrink-0" />
            <span>
              {isMn
                ? 'Яараарай — Зөвшөөрөх товч дарахгүй бол та лоббигоос автоматаар хасагдана!'
                : 'Hurry — you will be automatically removed from the lobby if you do not click Accept!'}
            </span>
          </div>
        )}
      </div>
    </section>
  );
};
