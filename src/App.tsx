/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Headphones, Languages, Lock, Mic, MicOff, PhoneOff, Radio } from 'lucide-react';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { TacticalVoiceProvider, useTacticalVoice } from './context/TacticalVoiceContext';
import { OWNER_ADMIN_EMAIL, isStaffMember } from './types/platform';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { HomePage } from './pages/HomePage';
import { MatchmakingPage } from './pages/MatchmakingPage';
import { RankingsPage } from './pages/RankingsPage';
import { TeamsPage } from './pages/TeamsPage';
import { TournamentsPage } from './pages/TournamentsPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { AdminPage } from './pages/AdminPage';
import { ShopPage } from './pages/ShopPage';
import { SocialPage } from './pages/SocialPage';
import { ChatLockPage } from './pages/ChatLockPage';
import { ErrorBoundary } from './components/ErrorBoundary';

const AdminProtectedRoute: React.FC = () => {
  const { currentUser, language, setActivePage } = usePlatform();
  const isMn = language === 'mn';

  if (!isStaffMember(currentUser)) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="surface-panel p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#ff5500]/10 border border-[#ff5500]/30 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#ff5500]" />
            </div>
            <div>
              <div className="text-overline text-[#ff5500]">
                {isMn ? 'ХАНДАЛТ ХЯЗГААРЛАГДСАН' : 'PROTECTED ROUTE'}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#f8fafc]">
                {isMn ? 'Админ & Модератор Самбар' : 'Admin & Moderator Dashboard'}
              </h2>
            </div>
          </div>

          <p className="text-sm text-[#9ca3af] leading-relaxed">
            {isMn
              ? `Энэ хэсэгт зөвхөн Эзэмшигч Админ (${OWNER_ADMIN_EMAIL}) болон эрх олгосон Модераторууд нэвтэрнэ.`
              : `Access to this panel is restricted to the Owner Admin (${OWNER_ADMIN_EMAIL}) and assigned Moderators.`}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!currentUser && (
              <button
                type="button"
                onClick={() => setActivePage('login')}
                className="cta-primary px-4 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {isMn ? 'Нэвтрэх' : 'Sign In'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="px-4 py-2.5 rounded-lg bg-[#1d1d22] hover:bg-[#26262c] border border-[#2d2d34] text-[#f1f1f1] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {isMn ? 'Нүүр хуудас руу буцах' : 'Back to Home'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <AdminPage />;
};

const PlatformShell: React.FC = () => {
  const { activePage, language, setLanguage } = usePlatform();
  const isMn = language === 'mn';

  const renderPage = () => {
    switch (activePage) {
      case 'home':
        return <HomePage />;
      case 'play':
        return <MatchmakingPage />;
      case 'rankings':
        return <RankingsPage />;
      case 'teams':
        return <TeamsPage />;
      case 'tournaments':
        return <TournamentsPage />;
      case 'social':
        return <SocialPage />;
      case 'shop':
        return <ShopPage />;
      case 'chatlock':
        return <ChatLockPage />;
      case 'profile':
        return <ProfilePage />;
      case 'login':
        return <LoginPage />;
      case 'admin':
        return <AdminProtectedRoute />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f8fafc] flex flex-col">
      <TopBar />

      <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-12">
        <div key={activePage} className="page-enter">
          {renderPage()}
        </div>
      </main>

      <footer className="hidden lg:flex items-center justify-between gap-4 px-8 py-5 border-t border-[#26262b] text-xs text-[#94a3b8] max-w-[1260px] w-full mx-auto">
        <div className="flex items-center gap-3">
          <span className="font-display font-bold text-[#f8fafc] tracking-wider uppercase">
            MONGOL <span className="text-[#FF5500]">FACEIT</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isMn
              ? 'Монголын Standoff 2 өрсөлдөөнт эспортын платформ (Axlebolt-той хамааралгүй)'
              : 'Competitive Standoff 2 Esports Platform for Mongolia (Not affiliated with Axlebolt)'}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#9ca3af]">
            <Languages className="w-3.5 h-3.5" />
            <span>{isMn ? 'Хэл:' : 'Lang:'}</span>
          </span>
          <div className="inline-flex rounded-lg bg-[#131316] border border-[#26262b] p-0.5">
            <button
              type="button"
              onClick={() => setLanguage('mn')}
              className={`px-2.5 py-0.5 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                language === 'mn' ? 'bg-[#ff5500] text-white' : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              MN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2.5 py-0.5 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                language === 'en' ? 'bg-[#ff5500] text-white' : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </footer>

      <FloatingVoiceDock />
      <Sidebar />
    </div>
  );
};

const FloatingVoiceDock: React.FC = () => {
  const { activePage, setActivePage, language } = usePlatform();
  const { activeRoomId, peers, muted, listenOnly, localSpeaking, toggleMute, leaveVoice } =
    useTacticalVoice();

  if (!activeRoomId || activePage === 'play') return null;
  const isMn = language === 'mn';

  return (
    <div className="fixed bottom-20 lg:bottom-5 right-4 z-40 surface-panel px-3.5 py-2.5 flex items-center gap-3 shadow-2xl border-[#ff5500]/45">
      <button
        type="button"
        onClick={() => setActivePage('play')}
        className="flex items-center gap-2 text-left cursor-pointer"
      >
        <span
          className={`w-2.5 h-2.5 rounded-full ${
            localSpeaking ? 'bg-[#60d480]' : 'bg-[#ff5500]'
          }`}
        />
        <div>
          <div className="text-[11px] font-bold text-[#f8fafc] flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[#ff5500]" />
            <span>{isMn ? 'Дуут суваг идэвхтэй' : 'Voice Connected'}</span>
          </div>
          <div className="text-[10px] font-mono-tabular text-[#94a3b8]">
            {peers.length} {isMn ? 'тоглогч' : 'in room'} · {isMn ? 'Өрөө рүү очих' : 'Return'}
          </div>
        </div>
      </button>
      <div className="flex items-center gap-1.5 pl-2 border-l border-[#26262e]">
        <button
          type="button"
          disabled={listenOnly}
          onClick={toggleMute}
          className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-45 ${
            muted || listenOnly
              ? 'bg-[#ef4444]/15 border-[#ef4444]/40 text-[#fca5a5]'
              : 'bg-[#191920] border-[#2c2c36] text-[#f8fafc]'
          }`}
          title={muted ? 'Unmute Mic' : 'Mute Mic'}
        >
          {listenOnly ? (
            <Headphones className="w-3.5 h-3.5" />
          ) : muted ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5 text-[#60d480]" />
          )}
        </button>
        <button
          type="button"
          onClick={leaveVoice}
          className="btn-danger-soft p-1.5 rounded-lg cursor-pointer"
          title={isMn ? 'Гарах' : 'Disconnect'}
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PlatformProvider>
        <TacticalVoiceProvider>
          <PlatformShell />
        </TacticalVoiceProvider>
      </PlatformProvider>
    </ErrorBoundary>
  );
}
