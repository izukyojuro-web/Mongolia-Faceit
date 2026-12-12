import React, { useMemo, useState } from 'react';
import {
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useTacticalVoice } from '../context/TacticalVoiceContext';
import { AvatarDisplay } from './AvatarDisplay';

interface TacticalVoiceWidgetProps {
  scopeType: 'lobby' | 'match';
  scopeId: string;
  teamSide?: 'A' | 'B' | null;
  teamAName?: string;
  teamBName?: string;
  compact?: boolean;
}

export const TacticalVoiceWidget: React.FC<TacticalVoiceWidgetProps> = ({
  scopeType,
  scopeId,
  teamSide = null,
  teamAName = 'Team A',
  teamBName = 'Team B',
  compact = false,
}) => {
  const { language, currentUser, setActivePage } = usePlatform();
  const {
    activeRoomId,
    status,
    errorMsg,
    dismissError,
    peers,
    muted,
    deafened,
    listenOnly,
    pttMode,
    pttActive,
    localSpeaking,
    micLevel,
    peerLevels,
    peerVolumes,
    locallyMutedPeers,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    setPttMode,
    setPttActive,
    retryMicrophone,
    setPeerVolume,
    toggleLocalPeerMute,
  } = useTacticalVoice();

  const isMn = language === 'mn';
  const [preferredMatchScope, setPreferredMatchScope] = useState<'team' | 'all'>(
    teamSide ? 'team' : 'all'
  );
  const [selectedMixerPeerId, setSelectedMixerPeerId] = useState<string | null>(null);

  const channels = useMemo(() => {
    if (scopeType === 'lobby') {
      return [
        {
          id: `lobby:${scopeId}`,
          label: isMn ? 'Лобби дуут суваг' : 'Lobby Comms',
          shortLabel: isMn ? 'Лобби' : 'Lobby',
        },
      ];
    }
    const list: { id: string; label: string; shortLabel: string }[] = [];
    if (teamSide === 'A') {
      list.push({
        id: `match:${scopeId}:teamA`,
        label: isMn ? `${teamAName} (Багийн чат)` : `${teamAName} Comms`,
        shortLabel: isMn ? 'Баг А' : 'Team Only',
      });
    } else if (teamSide === 'B') {
      list.push({
        id: `match:${scopeId}:teamB`,
        label: isMn ? `${teamBName} (Багийн чат)` : `${teamBName} Comms`,
        shortLabel: isMn ? 'Баг Б' : 'Team Only',
      });
    }
    list.push({
      id: `match:${scopeId}:all`,
      label: isMn ? 'Бүх тоглогчид (Өрөө)' : 'All Room',
      shortLabel: isMn ? 'Нийт өрөө' : 'All Room',
    });
    return list;
  }, [scopeType, scopeId, teamSide, teamAName, teamBName, isMn]);

  const targetChannelId = useMemo(() => {
    if (scopeType === 'lobby') return `lobby:${scopeId}`;
    if (preferredMatchScope === 'team' && (teamSide === 'A' || teamSide === 'B')) {
      return `match:${scopeId}:team${teamSide}`;
    }
    return `match:${scopeId}:all`;
  }, [scopeType, scopeId, preferredMatchScope, teamSide]);

  const isConnectedHere = Boolean(
    activeRoomId && channels.some((c) => c.id === activeRoomId)
  );
  const activeChannel = channels.find((c) => c.id === activeRoomId) ?? channels[0];

  const handleSwitchChannel = (nextRoomId: string) => {
    if (nextRoomId.endsWith(':all')) {
      setPreferredMatchScope('all');
    } else {
      setPreferredMatchScope('team');
    }
    if (isConnectedHere && nextRoomId !== activeRoomId) {
      void joinVoice(nextRoomId);
    }
  };

  return (
    <section className="surface-panel overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#222228] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
              isConnectedHere
                ? localSpeaking
                  ? 'bg-[#60d480]/15 border-[#60d480]/55 text-[#60d480]'
                  : 'bg-[#ff5500]/15 border-[#ff5500]/45 text-[#ff5500]'
                : 'bg-[#17171d] border-[#26262e] text-[#94a3b8]'
            }`}
          >
            <Radio className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-bold text-[#f8fafc] truncate">
                {isMn ? 'Тактик Дуут Холбоо (Voice Comms)' : 'Tactical Voice Comms'}
              </h3>
              {isConnectedHere && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono-tabular font-bold text-[#60d480]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60d480]" />
                  <span>{status === 'listen_only' ? (isMn ? 'СОНСОХ' : 'LISTEN') : 'LIVE P2P'}</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#94a3b8] truncate">
              {isConnectedHere
                ? `${activeChannel?.label ?? ''} · ${peers.length} ${isMn ? 'холбогдсон' : 'connected'}`
                : isMn
                ? 'Тоглолтын үеэр багтайгаа шууд ярилцах WebRTC суваг'
                : 'Low-latency P2P browser voice channel for room callouts'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {channels.length > 1 && (
            <div className="segmented-shell inline-flex items-center gap-0.5">
              {channels.map((ch) => {
                const selected = isConnectedHere
                  ? activeRoomId === ch.id
                  : targetChannelId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleSwitchChannel(ch.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-[#ff5500] text-white'
                        : 'text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {ch.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {!isConnectedHere ? (
            <button
              type="button"
              disabled={!currentUser || status === 'connecting'}
              onClick={() => void joinVoice(targetChannelId)}
              className="cta-primary px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{isMn ? 'Дуудлагад нэгдэх' : 'Join Voice'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={leaveVoice}
              className="btn-danger-soft px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>{isMn ? 'Гарах' : 'Disconnect'}</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-2.5 bg-[#1f160a] border-b border-[#ffcc00]/30 text-xs text-amber-200 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <div className="flex items-center gap-2 shrink-0">
            {listenOnly && (
              <button
                type="button"
                onClick={() => void retryMicrophone()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#ff5500] text-white text-[11px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{isMn ? 'Микрофон шалгах' : 'Retry Mic'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={dismissError}
              className="text-[11px] text-[#cbd5e1] hover:text-white cursor-pointer"
            >
              {isMn ? 'Хаах' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}

      {isConnectedHere ? (
        <div className="p-4 space-y-3.5 bg-[#0b0b0e]">
          {/* Connected Participant Grid */}
          <div
            className={`grid gap-2.5 ${
              compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {peers.map((peer) => {
              const isSelf = currentUser?.id === peer.userId;
              const liveLevel = isSelf
                ? micLevel
                : Math.max(peerLevels[peer.userId] ?? 0, peer.speaking ? 48 : 0);
              const isTalking = isSelf ? localSpeaking : peer.speaking || (peerLevels[peer.userId] ?? 0) > 16;
              const isLocallyMuted = Boolean(locallyMutedPeers[peer.userId]);
              const vol = peerVolumes[peer.userId] ?? 100;
              const showMixer = !isSelf && selectedMixerPeerId === peer.userId;

              return (
                <div
                  key={peer.userId}
                  className={`rounded-xl border p-2.5 transition-colors space-y-2 ${
                    isTalking
                      ? 'bg-[#0f1f14] border-[#60d480]/60 shadow-[0_0_18px_-6px_rgba(96,212,128,0.5)]'
                      : 'bg-[#131318] border-[#24242c]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`rounded-full shrink-0 transition-shadow ${
                          isTalking ? 'ring-2 ring-[#60d480] ring-offset-2 ring-offset-[#0b0b0e]' : ''
                        }`}
                      >
                        <AvatarDisplay src={peer.avatarUrl} alt={peer.username} size="sm" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#f8fafc] truncate">
                          <span className="truncate">{peer.username}</span>
                          {isSelf && (
                            <span className="text-[10px] font-mono-tabular text-[#ff5500]">
                              ({isMn ? 'Та' : 'You'})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <div className="w-16 h-1 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-[#60d480] transition-all duration-100"
                              style={{ width: `${isTalking ? Math.max(20, liveLevel) : liveLevel}%` }}
                            />
                          </div>
                          {peer.teamSide && (
                            <span className="text-[10px] font-mono-tabular text-[#94a3b8]">
                              {peer.teamSide === 'A' ? 'TEAM A' : 'TEAM B'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {peer.listenOnly ? (
                        <span
                          title={isMn ? 'Зөвхөн сонсох горим' : 'Listen Only'}
                          className="p-1 text-[#fbbf24]"
                        >
                          <Headphones className="w-3.5 h-3.5" />
                        </span>
                      ) : peer.deafened ? (
                        <span title={isMn ? 'Чихэвч хаасан' : 'Deafened'} className="p-1 text-[#ef4444]">
                          <HeadphoneOff className="w-3.5 h-3.5" />
                        </span>
                      ) : peer.muted ? (
                        <span title={isMn ? 'Мик хаасан' : 'Muted'} className="p-1 text-[#ef4444]">
                          <MicOff className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span
                          title={isMn ? 'Идэвхтэй' : 'Active Mic'}
                          className={`p-1 ${isTalking ? 'text-[#60d480]' : 'text-[#94a3b8]'}`}
                        >
                          <Mic className="w-3.5 h-3.5" />
                        </span>
                      )}

                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedMixerPeerId((prev) =>
                              prev === peer.userId ? null : peer.userId
                            )
                          }
                          title={isMn ? 'Дууны тохиргоо' : 'Player Volume'}
                          className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                            isLocallyMuted
                              ? 'text-[#ef4444]'
                              : showMixer
                              ? 'text-[#ff5500]'
                              : 'text-[#94a3b8]'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {showMixer && !isSelf && (
                    <div className="pt-2 border-t border-[#22222a] flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => toggleLocalPeerMute(peer.userId)}
                        className="p-1 rounded bg-[#1b1b22] text-[#e2e8f0] hover:text-white cursor-pointer"
                        aria-label={isLocallyMuted ? 'Unmute peer' : 'Mute peer'}
                      >
                        {isLocallyMuted ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#ef4444]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#60d480]" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={isLocallyMuted ? 0 : vol}
                        onChange={(e) => setPeerVolume(peer.userId, Number(e.target.value))}
                        className="flex-1 accent-[#ff5500] cursor-pointer h-1.5"
                      />
                      <span className="font-mono-tabular text-[#94a3b8] w-8 text-right">
                        {isLocallyMuted ? '0%' : `${vol}%`}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Local Controls Bar */}
          <div className="pt-3 border-t border-[#1e1e26] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={listenOnly}
                onClick={toggleMute}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 ${
                  muted || listenOnly
                    ? 'bg-[#ef4444]/15 border-[#ef4444]/40 text-[#fca5a5]'
                    : 'bg-[#18181f] border-[#2c2c36] text-[#f8fafc] hover:border-[#ff5500]/50'
                }`}
              >
                {muted || listenOnly ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#60d480]" />}
                <span>
                  {listenOnly
                    ? isMn
                      ? 'Микгүй'
                      : 'No Mic'
                    : muted
                    ? isMn
                      ? 'Мик хаасан'
                      : 'Muted'
                    : isMn
                    ? 'Мик нээлттэй'
                    : 'Mic On'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleDeafen}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  deafened
                    ? 'bg-[#ef4444]/15 border-[#ef4444]/40 text-[#fca5a5]'
                    : 'bg-[#18181f] border-[#2c2c36] text-[#f8fafc] hover:border-[#ff5500]/50'
                }`}
              >
                {deafened ? <HeadphoneOff className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
                <span>{deafened ? (isMn ? 'Дуу хаасан' : 'Deafened') : isMn ? 'Чихэвч' : 'Audio On'}</span>
              </button>

              <button
                type="button"
                onClick={() => setPttMode(!pttMode)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  pttMode
                    ? 'bg-[#ff5500]/15 border-[#ff5500]/45 text-[#ff5500]'
                    : 'bg-[#18181f] border-[#2c2c36] text-[#94a3b8] hover:text-white'
                }`}
              >
                {pttMode ? (isMn ? 'Товчоор ярих (V)' : 'PTT Mode (Hold V)') : isMn ? 'Нээлттэй мик' : 'Open Mic'}
              </button>
            </div>

            {pttMode && !listenOnly && (
              <button
                type="button"
                onMouseDown={() => setPttActive(true)}
                onMouseUp={() => setPttActive(false)}
                onMouseLeave={() => setPttActive(false)}
                onTouchStart={() => setPttActive(true)}
                onTouchEnd={() => setPttActive(false)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors select-none cursor-pointer ${
                  pttActive
                    ? 'bg-[#60d480] text-[#051408]'
                    : 'bg-[#22222a] text-[#e2e8f0] hover:bg-[#2c2c36]'
                }`}
              >
                {pttActive
                  ? isMn
                    ? 'ЯРЬЖ БАЙНА...'
                    : 'TRANSMITTING...'
                  : isMn
                  ? 'Дарж ярих [V]'
                  : 'Hold to Talk [V]'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="px-4 sm:px-5 py-3 bg-[#0b0b0e] flex flex-wrap items-center justify-between gap-2 text-xs text-[#94a3b8]">
          <span>
            {!currentUser ? (
              <>
                {isMn
                  ? 'Дуут чатад нэгдэхийн тулд эхлээд нэвтэрнэ үү. '
                  : 'Sign in with Google to join tactical voice comms. '}
                <button
                  type="button"
                  onClick={() => setActivePage('login')}
                  className="text-[#ff5500] font-semibold hover:underline cursor-pointer"
                >
                  {isMn ? 'Нэвтрэх' : 'Sign In'}
                </button>
              </>
            ) : isMn ? (
              'Түр дарж ярих (V) эсвэл нээлттэй микрофон горимтой шууд холбоо.'
            ) : (
              'Connect for real-time P2P squad comms with per-player volume & Push-to-Talk (V).'
            )}
          </span>
        </div>
      )}
    </section>
  );
};
