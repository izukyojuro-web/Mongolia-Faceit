import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  ChevronLeft,
  Flag,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { usePlatform } from '../context/PlatformContext';
import { PrivateMessageRecord, getRankTier } from '../types/platform';

export const SocialPage: React.FC = () => {
  const {
    language,
    currentUser,
    players,
    friendIds,
    blockedIds,
    friendRequests,
    conversations,
    onlinePlayerIds,
    setActivePage,
    openPlayerProfile,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
    blockPlayer,
    unblockPlayer,
    fetchConversationMessages,
    sendPrivateMessage,
    markConversationRead,
    submitReport,
  } = usePlatform();

  const isMn = language === 'mn';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);
  const [messages, setMessages] = useState<PrivateMessageRecord[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'search' | 'blocked'>(
    'friends'
  );
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Harassment / Toxic Chat');
  const [reportDetails, setReportDetails] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const onlineSet = useMemo(() => new Set(onlinePlayerIds), [onlinePlayerIds]);
  const friendSet = useMemo(() => new Set(friendIds), [friendIds]);
  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const incomingRequests = useMemo(
    () =>
      currentUser
        ? friendRequests.filter(
            (fr) => fr.toPlayerId === currentUser.id && fr.status === 'pending'
          )
        : [],
    [friendRequests, currentUser]
  );

  const outgoingRequests = useMemo(
    () =>
      currentUser
        ? friendRequests.filter(
            (fr) => fr.fromPlayerId === currentUser.id && fr.status === 'pending'
          )
        : [],
    [friendRequests, currentUser]
  );

  const friendsList = useMemo(
    () =>
      players
        .filter((p) => friendSet.has(p.id) && !blockedSet.has(p.id))
        .sort(
          (a, b) =>
            Number(onlineSet.has(b.id) || b.isOnline) -
            Number(onlineSet.has(a.id) || a.isOnline)
        ),
    [players, friendSet, blockedSet, onlineSet]
  );

  const blockedList = useMemo(
    () => players.filter((p) => blockedSet.has(p.id)),
    [players, blockedSet]
  );

  const searchResults = useMemo(() => {
    if (!currentUser) return [];
    const q = searchQuery.trim().toLowerCase();
    return players
      .filter((p) => p.id !== currentUser.id && !p.id.startsWith('bot-'))
      .filter((p) => {
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          (p.mongolFaceitId ?? '').toLowerCase().includes(q) ||
          p.standoffId.includes(q)
        );
      })
      .slice(0, 20);
  }, [players, currentUser, searchQuery]);

  const activeConversation = useMemo(() => {
    if (!currentUser || !selectedPeerId) return null;
    return (
      conversations.find(
        (c) =>
          c.participantIds.includes(currentUser.id) && c.participantIds.includes(selectedPeerId)
      ) ?? null
    );
  }, [conversations, currentUser, selectedPeerId]);

  const selectedPeer = useMemo(
    () => (selectedPeerId ? players.find((p) => p.id === selectedPeerId) ?? null : null),
    [players, selectedPeerId]
  );

  useEffect(() => {
    if (selectedPeerId && !players.some((p) => p.id === selectedPeerId)) {
      setSelectedPeerId(null);
      setMobileView('list');
      return;
    }
    if (!selectedPeerId && friendsList.length > 0) {
      setSelectedPeerId(friendsList[0].id);
    } else if (!selectedPeerId && conversations.length > 0 && currentUser) {
      const other = conversations[0].participantIds.find((id) => id !== currentUser.id);
      if (other) setSelectedPeerId(other);
    }
  }, [selectedPeerId, players, friendsList, conversations, currentUser]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!activeConversation) {
        setMessages([]);
        return;
      }
      setLoadingMsgs(true);
      const res = await fetchConversationMessages(activeConversation.id);
      if (active) {
        if (res.ok) setMessages(res.messages);
        setLoadingMsgs(false);
        if (activeConversation.unreadCount > 0) {
          void markConversationRead(activeConversation.id);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [
    activeConversation?.id,
    activeConversation?.lastMessageAt,
    activeConversation?.lastMessageText,
    activeConversation?.unreadCount,
    fetchConversationMessages,
    markConversationRead,
  ]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <div className="surface-panel overflow-hidden">
          <div className="top-accent-line h-[2px] w-full" aria-hidden="true" />
          <div className="p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FF5500]/12 border border-[#FF5500]/30 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-[#FF5500]" />
              </div>
              <h1 className="font-display text-2xl font-bold text-white">
                {isMn ? 'Найз & Шууд Чат' : 'Friends & Private Chat'}
              </h1>
            </div>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              {isMn
                ? 'Тоглогч хайх, найзын хүсэлт илгээх болон хувийн чатаар холбогдохын тулд нэвтэрнэ үү.'
                : 'Sign in to search players, manage your friends list, and send private messages.'}
            </p>
            <button
              type="button"
              onClick={() => setActivePage('login')}
              className="cta-primary px-5 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isMn ? 'Нэвтрэх' : 'Sign In'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSendFriendRequest = async (target: string) => {
    const res = await sendFriendRequest(target);
    setFeedback({
      ok: res.ok,
      text: res.ok
        ? isMn
          ? 'Найзын хүсэлт илгээгдлээ.'
          : 'Friend request sent.'
        : res.error ?? 'Failed.',
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeer || !messageInput.trim() || sending) return;
    setSending(true);
    const text = messageInput.trim();
    setMessageInput('');
    const res = await sendPrivateMessage(selectedPeer.id, text);
    setSending(false);
    if (!res.ok) {
      setMessageInput(text);
      setFeedback({ ok: false, text: res.error ?? 'Message failed.' });
      return;
    }
    if (res.message) {
      setMessages((prev) => [...prev, res.message!]);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetId || !reportDetails.trim()) return;
    const res = await submitReport({
      reportedPlayerId: reportTargetId,
      matchCode: 'SOCIAL-DM',
      reason: reportReason,
      details: reportDetails.trim(),
    });
    setFeedback({
      ok: res.ok,
      text: res.ok
        ? isMn
          ? 'Гомдол модератор руу илгээгдлээ.'
          : 'Report submitted to moderators.'
        : res.error ?? 'Failed.',
    });
    if (res.ok) {
      setReportTargetId(null);
      setReportDetails('');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-overline text-[#FF5500] mb-1">
            {isMn ? 'НИЙГЭМ & ХАРИЛЦАА' : 'PLAYER NETWORK'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {isMn ? 'Найзууд & Хувийн Чат' : 'Friends & Private Chat'}
          </h1>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-1">
            {isMn
              ? 'Тоглогчдыг нэр, MF ID эсвэл Standoff 2 ID-аар хайж нэмээд шууд харилцаарай.'
              : 'Search players by username, MF ID, or Standoff 2 ID, track online status, and chat privately.'}
          </p>
        </div>

        <div className="segmented-shell flex-wrap self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('friends')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'friends' ? 'bg-[#FF5500] text-white shadow-sm' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            {isMn ? `Найзууд (${friendsList.length})` : `Friends (${friendsList.length})`}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'requests' ? 'bg-[#FF5500] text-white shadow-sm' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            {isMn ? `Хүсэлт (${incomingRequests.length})` : `Requests (${incomingRequests.length})`}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'search' ? 'bg-[#FF5500] text-white shadow-sm' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            {isMn ? 'Тоглогч хайх' : 'Find Players'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('blocked')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'blocked' ? 'bg-[#FF5500] text-white shadow-sm' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            {isMn ? `Блок (${blockedList.length})` : `Blocked (${blockedList.length})`}
          </button>
        </div>
      </header>

      {feedback && (
        <div
          className={`flex items-center justify-between px-4 py-3 rounded-xl border text-xs ${
            feedback.ok
              ? 'bg-[#0e1b10] border-emerald-500/35 text-emerald-300'
              : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[#94a3b8] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Unified Split-Pane Messaging Shell */}
      <div className="surface-panel overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:h-[640px]">
        {/* Left pane: Directory / Friends / Requests / Search / Blocked */}
        <div
          className={`lg:col-span-5 lg:border-r border-[#26262b] flex-col min-h-[380px] lg:min-h-0 ${
            mobileView === 'list' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {activeTab === 'search' && (
            <div className="p-4 border-b border-[#26262b] bg-[#0e0e11]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isMn
                      ? 'Нэр, MF-XXXXXX эсвэл Standoff 2 ID...'
                      : 'Username, MF-XXXXXX or Standoff 2 ID...'
                  }
                  className="input-arena w-full pl-9 pr-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-[#202026]">
            {activeTab === 'friends' && (
              <>
                {friendsList.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <div className="w-11 h-11 rounded-xl bg-[#19191d] border border-[#26262b] flex items-center justify-center mx-auto">
                      <Users className="w-5 h-5 text-[#A1A1AA]" />
                    </div>
                    <p className="text-sm text-[#A1A1AA]">
                      {isMn ? 'Танд одоогоор найз нэмээгүй байна.' : 'Your friends list is empty.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('search')}
                      className="cta-primary px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer"
                    >
                      {isMn ? 'Тоглогч хайх' : 'Find Players'}
                    </button>
                  </div>
                ) : (
                  friendsList.map((friend) => {
                    const isOnline = onlineSet.has(friend.id) || Boolean(friend.isOnline);
                    const conv = conversations.find((c) => c.participantIds.includes(friend.id));
                    const selected = selectedPeerId === friend.id;
                    return (
                      <div
                        key={friend.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                          selected ? 'bg-[#FF5500]/12' : 'hover:bg-[#19191d]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPeerId(friend.id);
                            setMobileView('chat');
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div
                            className={`shrink-0 rounded-full p-[1.5px] ${
                              isOnline ? 'ring-2 ring-[#60d480]/70' : 'opacity-85'
                            }`}
                            title={isOnline ? 'Online' : 'Offline'}
                          >
                            <AvatarDisplay
                              src={friend.avatarUrl}
                              alt={friend.username}
                              size="md"
                              frameId={friend.equippedFrameId}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-white truncate">
                                {friend.username}
                              </span>
                              {friend.isVerifiedPlayer && (
                                <ShieldCheck className="w-3.5 h-3.5 text-[#60d480] shrink-0" />
                              )}
                            </div>
                            <div className="text-xs text-[#A1A1AA] truncate">
                              {conv?.lastMessageText
                                ? conv.lastMessageText
                                : (
                                  <span className="font-mono-tabular">
                                    {friend.elo} ELO ·{' '}
                                    <span className={isOnline ? 'text-[#60d480] font-semibold' : 'text-[#94a3b8]'}>
                                      {isOnline
                                        ? isMn
                                          ? 'Онлайн'
                                          : 'Online'
                                        : isMn
                                        ? 'Оффлайн'
                                        : 'Offline'}
                                    </span>
                                  </span>
                                )}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {conv && conv.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FF5500] text-white text-[10px] font-bold font-mono-tabular">
                              {conv.unreadCount}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openPlayerProfile(friend.id)}
                            className="px-2.5 py-1 rounded-md bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-[11px] font-semibold text-[#D4D4D8] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
                          >
                            {isMn ? 'Профайл' : 'Profile'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {activeTab === 'requests' && (
              <div className="divide-y divide-[#26262b]">
                <div className="p-4 space-y-2.5">
                  <h2 className="text-xs font-bold text-[#94a3b8] uppercase tracking-wider">
                    {isMn ? 'Ирсэн хүсэлтүүд' : 'Incoming Requests'}
                  </h2>
                  {incomingRequests.length === 0 ? (
                    <p className="text-xs text-[#94a3b8]">
                      {isMn ? 'Хүлээгдэж буй хүсэлт алга.' : 'No pending requests.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-[#202026]">
                      {incomingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarDisplay
                              src={req.fromAvatarUrl}
                              alt={req.fromUsername}
                              size="sm"
                            />
                            <span className="text-sm font-semibold text-white truncate">
                              {req.fromUsername}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void respondFriendRequest(req.id, true)}
                              className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                              title={isMn ? 'Зөвшөөрөх' : 'Accept'}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void respondFriendRequest(req.id, false)}
                              className="p-1.5 rounded-lg bg-[#19191d] hover:bg-[#ef4444] border border-[#2a2a30] hover:border-[#ef4444] text-white transition-colors cursor-pointer"
                              title={isMn ? 'Татгалзах' : 'Decline'}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 space-y-2.5">
                  <h2 className="text-xs font-bold text-[#94a3b8] uppercase tracking-wider">
                    {isMn ? 'Илгээсэн хүсэлтүүд' : 'Outgoing Requests'}
                  </h2>
                  {outgoingRequests.length === 0 ? (
                    <p className="text-xs text-[#94a3b8]">
                      {isMn ? 'Илгээсэн хүсэлт алга.' : 'No outgoing requests.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-[#202026]">
                      {outgoingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="py-2.5 flex items-center justify-between text-xs"
                        >
                          <span className="text-white font-medium">{req.toUsername}</span>
                          <span className="text-[11px] text-[#94a3b8]">
                            {isMn ? 'Хүлээгдэж байна' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'search' &&
              (searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#94a3b8]">
                  {isMn ? 'Тоглогч олдсонгүй.' : 'No matching players found.'}
                </div>
              ) : (
                searchResults.map((p) => {
                  const isFriend = friendSet.has(p.id);
                  const isBlocked = blockedSet.has(p.id);
                  const isPending = friendRequests.some(
                    (fr) =>
                      fr.status === 'pending' &&
                      ((fr.fromPlayerId === currentUser.id && fr.toPlayerId === p.id) ||
                        (fr.fromPlayerId === p.id && fr.toPlayerId === currentUser.id))
                  );
                  const isOnline = onlineSet.has(p.id) || Boolean(p.isOnline);
                  return (
                    <div
                      key={p.id}
                      className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#19191d] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => openPlayerProfile(p.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <AvatarDisplay
                          src={p.avatarUrl}
                          alt={p.username}
                          size="sm"
                          frameId={p.equippedFrameId}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-white truncate">
                              {p.username}
                            </span>
                            {p.isVerifiedPlayer && (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                          </div>
                          <div className="text-xs text-[#94a3b8] tabular-nums">
                            {p.mongolFaceitId ?? 'MF'} · {p.elo} ELO ·{' '}
                            {isOnline ? 'Online' : 'Offline'}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isBlocked && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPeerId(p.id);
                              setMobileView('chat');
                            }}
                            className="p-1.5 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#26262b] text-[#a1a1aa] hover:text-white transition-colors cursor-pointer"
                            title={isMn ? 'Чат бичих' : 'Message'}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isFriend ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 px-2">
                            <UserCheck className="w-3.5 h-3.5" />
                            {isMn ? 'Найз' : 'Friend'}
                          </span>
                        ) : isPending ? (
                          <span className="text-[11px] text-[#94a3b8] px-2">
                            {isMn ? 'Хүлээгдэж' : 'Pending'}
                          </span>
                        ) : (
                          !isBlocked && (
                            <button
                              type="button"
                              onClick={() => void handleSendFriendRequest(p.id)}
                              className="px-2.5 py-1.5 rounded bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              {isMn ? 'Нэмэх' : 'Add'}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {activeTab === 'blocked' &&
              (blockedList.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#94a3b8]">
                  {isMn ? 'Блоклосон тоглогч алга.' : 'No blocked players.'}
                </div>
              ) : (
                blockedList.map((bp) => (
                  <div key={bp.id} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarDisplay src={bp.avatarUrl} alt={bp.username} size="sm" />
                      <span className="text-sm text-white truncate">{bp.username}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void unblockPlayer(bp.id)}
                      className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {isMn ? 'Блок гаргах' : 'Unblock'}
                    </button>
                  </div>
                ))
              ))}
          </div>

          {/* Also list recent non-friend DM conversations below friends */}
          {activeTab === 'friends' && conversations.length > 0 && (
            <div className="border-t border-[#26262b] p-3 space-y-1.5 bg-[#0e0e11]">
              <div className="px-1 text-[10px] font-bold text-[#94a3b8] uppercase tracking-wider">
                {isMn ? 'Сүүлийн чатууд' : 'Recent Conversations'}
              </div>
              {conversations.map((conv) => {
                const otherId = conv.participantIds.find((id) => id !== currentUser.id);
                const other = players.find((p) => p.id === otherId);
                if (!other) return null;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedPeerId(other.id);
                      setMobileView('chat');
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      selectedPeerId === other.id
                        ? 'bg-[#FF5500]/15 text-white border border-[#FF5500]/25'
                        : 'hover:bg-[#19191d] text-[#A1A1AA]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarDisplay src={other.avatarUrl} alt={other.username} size="xs" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {other.username}
                        </div>
                        <div className="text-[11px] text-[#A1A1AA] truncate">
                          {conv.lastMessageText || '...'}
                        </div>
                      </div>
                    </div>
                    {conv.unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#FF5500] text-white text-[10px] font-bold font-mono-tabular">
                        {conv.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right pane: Active Conversation Window */}
        <div
          className={`lg:col-span-7 flex-col min-h-[480px] lg:min-h-0 bg-[#0b0b0d] ${
            mobileView === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!selectedPeer ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#131316] border border-[#26262b] flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-[#A1A1AA]" />
              </div>
              <p className="text-sm text-[#A1A1AA] max-w-xs">
                {isMn
                  ? 'Чатлах тоглогчоо зүүн жагсаалтаас сонгоно уу.'
                  : 'Select a friend or player to start a private conversation.'}
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#26262b] bg-[#131316] flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileView('list')}
                    aria-label={isMn ? 'Буцах' : 'Back to contacts'}
                    className="lg:hidden p-1.5 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#26262b] text-[#e2e8f0] hover:text-white cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openPlayerProfile(selectedPeer.id)}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:text-[#FF5500] transition-colors"
                  >
                    <AvatarDisplay
                      src={selectedPeer.avatarUrl}
                      alt={selectedPeer.username}
                      size="md"
                      frameId={selectedPeer.equippedFrameId}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white truncate">
                          {selectedPeer.username}
                        </span>
                        {selectedPeer.isVerifiedPlayer && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#60d480]" />
                        )}
                      </div>
                      <div className="text-xs text-[#94a3b8] font-mono-tabular">
                        {getRankTier(selectedPeer.elo)} · {selectedPeer.elo} ELO ·{' '}
                        <span className={onlineSet.has(selectedPeer.id) || selectedPeer.isOnline ? 'text-[#60d480]' : 'text-[#94a3b8]'}>
                          {onlineSet.has(selectedPeer.id) || selectedPeer.isOnline
                            ? isMn
                              ? 'Онлайн'
                              : 'Online'
                            : isMn
                            ? 'Оффлайн'
                            : 'Offline'}
                        </span>
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {friendSet.has(selectedPeer.id) ? (
                    <button
                      type="button"
                      onClick={() => void removeFriend(selectedPeer.id)}
                      className="p-2 rounded-lg bg-[#19191d] hover:bg-[#222228] border border-[#2a2a30] text-[#A1A1AA] hover:text-white cursor-pointer transition-colors"
                      title={isMn ? 'Найзаас хасах' : 'Remove Friend'}
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  ) : (
                    !blockedSet.has(selectedPeer.id) && (
                      <button
                        type="button"
                        onClick={() => void handleSendFriendRequest(selectedPeer.id)}
                        className="cta-primary px-3 py-1.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {isMn ? 'Найз нэмэх' : 'Add Friend'}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => setReportTargetId(selectedPeer.id)}
                    className="p-2 rounded-lg bg-[#19191d] hover:bg-[#222228] border border-[#2a2a30] text-[#A1A1AA] hover:text-[#FFCC00] cursor-pointer transition-colors"
                    title={isMn ? 'Мэдэгдэх / Гомдол' : 'Report Player'}
                  >
                    <Flag className="w-4 h-4" />
                  </button>

                  {blockedSet.has(selectedPeer.id) ? (
                    <button
                      type="button"
                      onClick={() => void unblockPlayer(selectedPeer.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#19191d] border border-[#2a2a30] text-white text-xs cursor-pointer"
                    >
                      {isMn ? 'Блок гаргах' : 'Unblock'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void blockPlayer(selectedPeer.id)}
                      className="p-2 rounded-lg bg-[#19191d] hover:bg-[#222228] border border-[#2a2a30] text-[#A1A1AA] hover:text-[#EF4444] cursor-pointer transition-colors"
                      title={isMn ? 'Блоклох' : 'Block Player'}
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {reportTargetId === selectedPeer.id && (
                <form
                  onSubmit={handleReportSubmit}
                  className="p-3.5 bg-[#111114] border-b border-[#26262b] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-white">
                    <span>
                      {isMn
                        ? `${selectedPeer.username}-г мэдэгдэх`
                        : `Report ${selectedPeer.username}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReportTargetId(null)}
                      className="text-[#94a3b8] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="input-arena px-2.5 py-1.5 text-xs"
                    >
                      <option value="Harassment / Toxic Chat">Harassment / Toxic Chat</option>
                      <option value="Scam / Fake Match">Scam / Fake Match</option>
                      <option value="Impersonation">Impersonation</option>
                    </select>
                    <input
                      type="text"
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder={isMn ? 'Шалтгаанаа бичнэ үү...' : 'Describe the issue...'}
                      className="input-arena flex-1 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="cta-primary px-3.5 py-1.5 rounded-lg bg-[#FF5500] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      {isMn ? 'Илгээх' : 'Submit'}
                    </button>
                  </div>
                </form>
              )}

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {loadingMsgs && messages.length === 0 ? (
                  <div className="space-y-2.5 py-4 text-xs text-[#94a3b8]">
                    <div className="h-10 w-2/3 rounded-xl bg-[#16161a] border border-[#26262b]" />
                    <div className="h-10 w-1/2 rounded-xl bg-[#16161a] border border-[#26262b] ml-auto" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#94a3b8]">
                    {isMn
                      ? 'Анхны зурвасаа бичиж харилцаа эхлүүлээрэй.'
                      : 'No messages yet. Say hello!'}
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMe = m.senderId === currentUser.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] px-3.5 py-2.5 rounded-xl text-sm break-words ${
                            isMe
                              ? 'bg-[#FF5500] text-white shadow-[0_6px_18px_-6px_rgba(255,85,0,0.45)]'
                              : 'bg-[#16161a] border border-[#26262b] text-[#f8fafc]'
                          }`}
                        >
                          {m.body}
                        </div>
                        <span className="text-[10px] text-[#94a3b8] mt-1 font-mono-tabular">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {blockedSet.has(selectedPeer.id) ? (
                <div className="p-3.5 border-t border-[#26262b] text-center text-xs text-[#94a3b8] bg-[#131316]">
                  {isMn
                    ? 'Та энэ тоглогчийг блоклосон тул чат бичих боломжгүй.'
                    : 'Unblock this player to send messages.'}
                </div>
              ) : (
                <form
                  onSubmit={handleSendMessage}
                  className="p-3.5 border-t border-[#26262b] bg-[#131316] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    placeholder={
                      isMn
                        ? `${selectedPeer.username}-д зурвас бичих...`
                        : `Message ${selectedPeer.username}...`
                    }
                    maxLength={600}
                    className="input-arena flex-1 px-3.5 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sending || !messageInput.trim()}
                    className="cta-primary px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isMn ? 'Илгээх' : 'Send'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
