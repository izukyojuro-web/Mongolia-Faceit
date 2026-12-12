import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePlatform } from './PlatformContext';

export interface VoicePeerInfo {
  userId: string;
  username: string;
  avatarUrl: string;
  teamSide: 'A' | 'B' | null;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  listenOnly: boolean;
}

export type VoiceConnectionStatus = 'idle' | 'connecting' | 'connected' | 'listen_only' | 'error';

interface PeerRuntime {
  pc: RTCPeerConnection;
  remoteStream: MediaStream | null;
  audioEl: HTMLAudioElement | null;
  iceQueue: RTCIceCandidateInit[];
  analyser: AnalyserNode | null;
  sourceNode: MediaStreamAudioSourceNode | null;
}

interface TacticalVoiceContextValue {
  activeRoomId: string | null;
  status: VoiceConnectionStatus;
  errorMsg: string | null;
  dismissError: () => void;
  peers: VoicePeerInfo[];
  muted: boolean;
  deafened: boolean;
  listenOnly: boolean;
  pttMode: boolean;
  pttActive: boolean;
  localSpeaking: boolean;
  micLevel: number;
  peerLevels: Record<string, number>;
  peerVolumes: Record<string, number>;
  locallyMutedPeers: Record<string, boolean>;
  joinVoice: (roomId: string) => Promise<void>;
  leaveVoice: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  setPttMode: (enabled: boolean) => void;
  setPttActive: (active: boolean) => void;
  retryMicrophone: () => Promise<void>;
  setPeerVolume: (userId: string, volume: number) => void;
  toggleLocalPeerMute: (userId: string) => void;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const TacticalVoiceContext = createContext<TacticalVoiceContextValue | null>(null);

export const TacticalVoiceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    currentLobby,
    activeMatch,
    wsConnected,
    sendWsMessage,
    subscribeWsMessage,
  } = usePlatform();

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [status, setStatus] = useState<VoiceConnectionStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [peers, setPeers] = useState<VoicePeerInfo[]>([]);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [listenOnly, setListenOnly] = useState(false);
  const [pttMode, setPttMode] = useState(false);
  const [pttActive, setPttActive] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [peerLevels, setPeerLevels] = useState<Record<string, number>>({});
  const [peerVolumes, setPeerVolumes] = useState<Record<string, number>>({});
  const [locallyMutedPeers, setLocallyMutedPeers] = useState<Record<string, boolean>>({});

  const activeRoomRef = useRef<string | null>(null);
  activeRoomRef.current = activeRoomId;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const deafenedRef = useRef(deafened);
  deafenedRef.current = deafened;
  const listenOnlyRef = useRef(listenOnly);
  listenOnlyRef.current = listenOnly;
  const pttModeRef = useRef(pttMode);
  pttModeRef.current = pttMode;
  const pttActiveRef = useRef(pttActive);
  pttActiveRef.current = pttActive;
  const localSpeakingRef = useRef(localSpeaking);
  localSpeakingRef.current = localSpeaking;
  const peerVolumesRef = useRef(peerVolumes);
  peerVolumesRef.current = peerVolumes;
  const locallyMutedPeersRef = useRef(locallyMutedPeers);
  locallyMutedPeersRef.current = locallyMutedPeers;

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const localSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const peerRuntimesRef = useRef<Map<string, PeerRuntime>>(new Map());

  const getAudioContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const syncTrackEnabled = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const shouldTransmit =
      !listenOnlyRef.current &&
      !mutedRef.current &&
      !deafenedRef.current &&
      (!pttModeRef.current || pttActiveRef.current);
    for (const track of stream.getAudioTracks()) {
      track.enabled = shouldTransmit;
    }
  }, []);

  const closePeerRuntime = useCallback((peerId: string) => {
    const runtime = peerRuntimesRef.current.get(peerId);
    if (!runtime) return;
    peerRuntimesRef.current.delete(peerId);
    try {
      runtime.sourceNode?.disconnect();
    } catch {
      // Ignore
    }
    if (runtime.audioEl) {
      runtime.audioEl.pause();
      runtime.audioEl.srcObject = null;
      runtime.audioEl.remove();
    }
    try {
      runtime.pc.ontrack = null;
      runtime.pc.onicecandidate = null;
      runtime.pc.onconnectionstatechange = null;
      runtime.pc.close();
    } catch {
      // Ignore
    }
  }, []);

  const stopLocalMedia = useCallback(() => {
    try {
      localSourceRef.current?.disconnect();
    } catch {
      // Ignore
    }
    localSourceRef.current = null;
    localAnalyserRef.current = null;
    if (localStreamRef.current) {
      for (const t of localStreamRef.current.getTracks()) {
        t.stop();
      }
      localStreamRef.current = null;
    }
  }, []);

  const leaveVoice = useCallback(() => {
    const room = activeRoomRef.current;
    if (room) {
      sendWsMessage({ type: 'voice:leave', roomId: room });
    }
    for (const peerId of Array.from(peerRuntimesRef.current.keys())) {
      closePeerRuntime(peerId);
    }
    stopLocalMedia();
    setActiveRoomId(null);
    setStatus('idle');
    setPeers([]);
    setLocalSpeaking(false);
    setMicLevel(0);
    setPeerLevels({});
    setPttActive(false);
  }, [closePeerRuntime, sendWsMessage, stopLocalMedia]);

  const acquireMicStream = useCallback(async (): Promise<{ stream: MediaStream | null; err?: string }> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { stream: null, err: 'Microphone API is unavailable in this browser.' };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      const ctx = getAudioContext();
      if (ctx) {
        try {
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.45;
          source.connect(analyser);
          localSourceRef.current = source;
          localAnalyserRef.current = analyser;
        } catch {
          // Non-fatal: VAD still gracefully skipped
        }
      }
      return { stream };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.name === 'NotAllowedError'
            ? 'Microphone permission denied — joined in listen-only mode.'
            : err.name === 'NotFoundError'
            ? 'No microphone detected — joined in listen-only mode.'
            : `Mic unavailable (${err.message}) — joined in listen-only mode.`
          : 'Microphone unavailable — joined in listen-only mode.';
      return { stream: null, err: msg };
    }
  }, [getAudioContext]);

  const attachLocalTracks = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const senders = pc.getSenders();
    for (const track of stream.getAudioTracks()) {
      const existing = senders.find((s) => s.track?.kind === 'audio');
      if (existing) {
        void existing.replaceTrack(track).catch(() => {});
      } else {
        pc.addTrack(track, stream);
      }
    }
  }, []);

  const ensurePeerConnection = useCallback(
    (remoteUserId: string, initiateOffer: boolean): PeerRuntime => {
      const existing = peerRuntimesRef.current.get(remoteUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      const runtime: PeerRuntime = {
        pc,
        remoteStream: null,
        audioEl: null,
        iceQueue: [],
        analyser: null,
        sourceNode: null,
      };
      peerRuntimesRef.current.set(remoteUserId, runtime);

      // Receive-only transceiver guarantee so listen-only clients still negotiate audio smoothly
      if (localStreamRef.current) {
        attachLocalTracks(pc);
      } else {
        try {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        } catch {
          // Fallback cleanly
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && activeRoomRef.current) {
          sendWsMessage({
            type: 'voice:signal',
            roomId: activeRoomRef.current,
            targetUserId: remoteUserId,
            signalType: 'ice',
            payload: ev.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] ?? new MediaStream([ev.track]);
        runtime.remoteStream = stream;

        if (!runtime.audioEl && typeof document !== 'undefined') {
          const audio = document.createElement('audio');
          audio.autoplay = true;
          audio.setAttribute('playsinline', 'true');
          audio.style.display = 'none';
          document.body.appendChild(audio);
          runtime.audioEl = audio;
        }
        if (runtime.audioEl) {
          runtime.audioEl.srcObject = stream;
          const vol = peerVolumesRef.current[remoteUserId] ?? 100;
          runtime.audioEl.volume = Math.max(0, Math.min(1, vol / 100));
          runtime.audioEl.muted = Boolean(
            deafenedRef.current || locallyMutedPeersRef.current[remoteUserId]
          );
          void runtime.audioEl.play().catch(() => {});
        }

        const ctx = getAudioContext();
        if (ctx) {
          try {
            runtime.sourceNode?.disconnect();
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = 0.45;
            src.connect(analyser);
            runtime.sourceNode = src;
            runtime.analyser = analyser;
          } catch {
            // Non-fatal
          }
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          closePeerRuntime(remoteUserId);
        }
      };

      if (initiateOffer && activeRoomRef.current) {
        void pc
          .createOffer({ offerToReceiveAudio: true })
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription && activeRoomRef.current) {
              sendWsMessage({
                type: 'voice:signal',
                roomId: activeRoomRef.current,
                targetUserId: remoteUserId,
                signalType: 'offer',
                payload: pc.localDescription.toJSON(),
              });
            }
          })
          .catch(() => {});
      }

      return runtime;
    },
    [attachLocalTracks, closePeerRuntime, getAudioContext, sendWsMessage]
  );

  const joinVoice = useCallback(
    async (roomId: string) => {
      if (!currentUserRef.current) {
        setErrorMsg('Sign in with Google to use Tactical Voice Chat.');
        return;
      }
      if (!wsConnected) {
        setErrorMsg('Real-time connection offline. Reconnecting...');
        return;
      }

      if (activeRoomRef.current && activeRoomRef.current !== roomId) {
        for (const peerId of Array.from(peerRuntimesRef.current.keys())) {
          closePeerRuntime(peerId);
        }
        sendWsMessage({ type: 'voice:leave', roomId: activeRoomRef.current });
      }

      setErrorMsg(null);
      setStatus('connecting');
      setActiveRoomId(roomId);
      activeRoomRef.current = roomId;

      let isListenOnly = false;
      if (!localStreamRef.current) {
        const mic = await acquireMicStream();
        if (!mic.stream) {
          isListenOnly = true;
          setListenOnly(true);
          if (mic.err) setErrorMsg(mic.err);
        } else {
          setListenOnly(false);
          setStatus('connected');
        }
      } else {
        setListenOnly(false);
      }

      listenOnlyRef.current = isListenOnly;
      syncTrackEnabled();

      sendWsMessage({
        type: 'voice:join',
        roomId,
        muted: mutedRef.current,
        deafened: deafenedRef.current,
        listenOnly: isListenOnly,
      });

      setStatus(isListenOnly ? 'listen_only' : 'connected');
    },
    [acquireMicStream, closePeerRuntime, sendWsMessage, syncTrackEnabled, wsConnected]
  );

  const retryMicrophone = useCallback(async () => {
    stopLocalMedia();
    setErrorMsg(null);
    const mic = await acquireMicStream();
    if (!mic.stream) {
      setListenOnly(true);
      listenOnlyRef.current = true;
      setStatus(activeRoomRef.current ? 'listen_only' : 'idle');
      if (mic.err) setErrorMsg(mic.err);
      return;
    }
    setListenOnly(false);
    listenOnlyRef.current = false;
    syncTrackEnabled();

    if (activeRoomRef.current) {
      setStatus('connected');
      for (const [remoteId, runtime] of peerRuntimesRef.current.entries()) {
        attachLocalTracks(runtime.pc);
        if ((currentUserRef.current?.id ?? '') < remoteId) {
          void runtime.pc
            .createOffer()
            .then((offer) => runtime.pc.setLocalDescription(offer))
            .then(() => {
              if (runtime.pc.localDescription && activeRoomRef.current) {
                sendWsMessage({
                  type: 'voice:signal',
                  roomId: activeRoomRef.current,
                  targetUserId: remoteId,
                  signalType: 'offer',
                  payload: runtime.pc.localDescription.toJSON(),
                });
              }
            })
            .catch(() => {});
        }
      }
      sendWsMessage({
        type: 'voice:state',
        roomId: activeRoomRef.current,
        listenOnly: false,
        muted: mutedRef.current,
        deafened: deafenedRef.current,
      });
    }
  }, [acquireMicStream, attachLocalTracks, sendWsMessage, stopLocalMedia, syncTrackEnabled]);

  // Apply mute/deafen/ptt audio changes & push state updates to room
  useEffect(() => {
    syncTrackEnabled();
    if (activeRoomRef.current) {
      sendWsMessage({
        type: 'voice:state',
        roomId: activeRoomRef.current,
        muted: muted || (pttMode && !pttActive),
        deafened,
        listenOnly,
      });
    }
  }, [muted, deafened, listenOnly, pttMode, pttActive, sendWsMessage, syncTrackEnabled]);

  // Update remote audio output volumes & mutes dynamically
  useEffect(() => {
    for (const [peerId, runtime] of peerRuntimesRef.current.entries()) {
      if (runtime.audioEl) {
        const vol = peerVolumes[peerId] ?? 100;
        runtime.audioEl.volume = Math.max(0, Math.min(1, vol / 100));
        runtime.audioEl.muted = Boolean(deafened || locallyMutedPeers[peerId]);
      }
    }
  }, [deafened, peerVolumes, locallyMutedPeers]);

  // WebSocket signaling listener
  useEffect(() => {
    const unsubscribe = subscribeWsMessage((rawMsg) => {
      const type = typeof rawMsg.type === 'string' ? rawMsg.type : '';
      const roomId = typeof rawMsg.roomId === 'string' ? rawMsg.roomId : '';

      if (type === 'voice:error' && (!activeRoomRef.current || roomId === activeRoomRef.current)) {
        const err = typeof rawMsg.error === 'string' ? rawMsg.error : 'Voice channel error.';
        setErrorMsg(err);
        leaveVoice();
        return;
      }

      if (!activeRoomRef.current || roomId !== activeRoomRef.current) return;

      if (type === 'voice:peers' && Array.isArray(rawMsg.peers)) {
        const incoming = rawMsg.peers as VoicePeerInfo[];
        setPeers(incoming);
        const me = currentUserRef.current;
        if (!me) return;

        const incomingIds = new Set(incoming.map((p) => p.userId));
        for (const existingPeerId of Array.from(peerRuntimesRef.current.keys())) {
          if (!incomingIds.has(existingPeerId)) {
            closePeerRuntime(existingPeerId);
          }
        }

        for (const p of incoming) {
          if (p.userId === me.id) continue;
          if (!peerRuntimesRef.current.has(p.userId)) {
            const initiate = me.id < p.userId;
            ensurePeerConnection(p.userId, initiate);
          }
        }
        return;
      }

      if (type === 'voice:peer-left' && typeof rawMsg.userId === 'string') {
        closePeerRuntime(rawMsg.userId);
        return;
      }

      if (type === 'voice:signal') {
        const fromUserId = typeof rawMsg.fromUserId === 'string' ? rawMsg.fromUserId : '';
        const signalType = rawMsg.signalType as 'offer' | 'answer' | 'ice';
        const payload = rawMsg.payload;
        if (!fromUserId || !payload) return;

        const runtime = ensurePeerConnection(fromUserId, false);
        const pc = runtime.pc;

        if (signalType === 'offer') {
          void pc
            .setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit))
            .then(async () => {
              while (runtime.iceQueue.length > 0) {
                const candidate = runtime.iceQueue.shift();
                if (candidate) {
                  await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
                }
              }
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (pc.localDescription && activeRoomRef.current) {
                sendWsMessage({
                  type: 'voice:signal',
                  roomId: activeRoomRef.current,
                  targetUserId: fromUserId,
                  signalType: 'answer',
                  payload: pc.localDescription.toJSON(),
                });
              }
            })
            .catch(() => {});
        } else if (signalType === 'answer') {
          void pc
            .setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit))
            .then(async () => {
              while (runtime.iceQueue.length > 0) {
                const candidate = runtime.iceQueue.shift();
                if (candidate) {
                  await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
                }
              }
            })
            .catch(() => {});
        } else if (signalType === 'ice') {
          const candidateInit = payload as RTCIceCandidateInit;
          if (pc.remoteDescription && pc.remoteDescription.type) {
            void pc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
          } else {
            runtime.iceQueue.push(candidateInit);
          }
        }
      }
    });

    return unsubscribe;
  }, [closePeerRuntime, ensurePeerConnection, leaveVoice, sendWsMessage, subscribeWsMessage]);

  // Real Web Audio API frequency sampling for speaking rings & mic equalizer meters
  useEffect(() => {
    if (!activeRoomId) return;
    const freqBuf = new Uint8Array(64);
    const interval = window.setInterval(() => {
      // Sample local mic
      const localAnalyser = localAnalyserRef.current;
      const canTransmit =
        !listenOnlyRef.current &&
        !mutedRef.current &&
        !deafenedRef.current &&
        (!pttModeRef.current || pttActiveRef.current);

      let nextMicLvl = 0;
      let nextSpeaking = false;
      if (localAnalyser && canTransmit) {
        localAnalyser.getByteFrequencyData(freqBuf);
        let sum = 0;
        for (let i = 0; i < freqBuf.length; i++) sum += freqBuf[i];
        const avg = sum / freqBuf.length;
        nextMicLvl = Math.min(100, Math.round((avg / 90) * 100));
        nextSpeaking = avg > 14;
      }
      setMicLevel(nextMicLvl);
      if (nextSpeaking !== localSpeakingRef.current) {
        localSpeakingRef.current = nextSpeaking;
        setLocalSpeaking(nextSpeaking);
        if (activeRoomRef.current) {
          sendWsMessage({
            type: 'voice:state',
            roomId: activeRoomRef.current,
            speaking: nextSpeaking,
          });
        }
      }

      // Sample remote peers locally for smooth audio meters
      const nextRemoteLevels: Record<string, number> = {};
      for (const [peerId, runtime] of peerRuntimesRef.current.entries()) {
        if (
          runtime.analyser &&
          !deafenedRef.current &&
          !locallyMutedPeersRef.current[peerId]
        ) {
          runtime.analyser.getByteFrequencyData(freqBuf);
          let sum = 0;
          for (let i = 0; i < freqBuf.length; i++) sum += freqBuf[i];
          const avg = sum / freqBuf.length;
          nextRemoteLevels[peerId] = Math.min(100, Math.round((avg / 85) * 100));
        } else {
          nextRemoteLevels[peerId] = 0;
        }
      }
      setPeerLevels(nextRemoteLevels);
    }, 115);

    return () => window.clearInterval(interval);
  }, [activeRoomId, sendWsMessage]);

  // Push-to-Talk KeyV global shortcut (when not focused in an input/textarea)
  useEffect(() => {
    if (!activeRoomId || !pttMode) return;
    const isEditable = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyV' && !e.repeat && !isEditable(e.target)) {
        setPttActive(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyV') {
        setPttActive(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => setPttActive(false));
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeRoomId, pttMode]);

  // Re-join voice channel automatically if WebSocket reconnects while session active
  const prevWsConnectedRef = useRef(wsConnected);
  useEffect(() => {
    if (wsConnected && !prevWsConnectedRef.current && activeRoomRef.current && currentUserRef.current) {
      sendWsMessage({
        type: 'voice:join',
        roomId: activeRoomRef.current,
        muted: mutedRef.current,
        deafened: deafenedRef.current,
        listenOnly: listenOnlyRef.current,
      });
    }
    prevWsConnectedRef.current = wsConnected;
  }, [wsConnected, sendWsMessage]);

  // Leave voice automatically if user exits the active lobby/match or signs out
  useEffect(() => {
    if (!activeRoomId) return;
    if (!currentUser) {
      leaveVoice();
      return;
    }
    if (activeRoomId.startsWith('lobby:')) {
      const lobbyId = activeRoomId.slice('lobby:'.length);
      if (!currentLobby || currentLobby.id !== lobbyId) {
        leaveVoice();
      }
    } else if (activeRoomId.startsWith('match:')) {
      const matchId = activeRoomId.split(':')[1];
      if (!activeMatch || activeMatch.id !== matchId || activeMatch.status === 'cancelled' || activeMatch.status === 'verified') {
        leaveVoice();
      }
    }
  }, [activeRoomId, currentUser, currentLobby, activeMatch, leaveVoice]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      for (const peerId of Array.from(peerRuntimesRef.current.keys())) {
        closePeerRuntime(peerId);
      }
      stopLocalMedia();
    };
  }, [closePeerRuntime, stopLocalMedia]);

  const value = useMemo<TacticalVoiceContextValue>(
    () => ({
      activeRoomId,
      status,
      errorMsg,
      dismissError: () => setErrorMsg(null),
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
      toggleMute: () => {
        setMuted((prev) => {
          const next = !prev;
          if (!next && deafenedRef.current) setDeafened(false);
          return next;
        });
      },
      toggleDeafen: () => {
        setDeafened((prev) => !prev);
      },
      setPttMode,
      setPttActive,
      retryMicrophone,
      setPeerVolume: (userId: string, volume: number) => {
        const clamped = Math.max(0, Math.min(100, Math.round(volume)));
        setPeerVolumes((prev) => ({ ...prev, [userId]: clamped }));
      },
      toggleLocalPeerMute: (userId: string) => {
        setLocallyMutedPeers((prev) => ({ ...prev, [userId]: !prev[userId] }));
      },
    }),
    [
      activeRoomId,
      status,
      errorMsg,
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
      retryMicrophone,
    ]
  );

  return <TacticalVoiceContext.Provider value={value}>{children}</TacticalVoiceContext.Provider>;
};

export function useTacticalVoice() {
  const ctx = useContext(TacticalVoiceContext);
  if (!ctx) throw new Error('useTacticalVoice must be used within TacticalVoiceProvider');
  return ctx;
}
