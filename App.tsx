
import React, { Component, useState, useEffect, Suspense, ReactNode, useCallback, memo, useMemo, useTransition } from 'react';
import { LayoutDashboard, Users, MapPin, Scan, Sparkles, X, Trophy, Zap, Clock, Loader, AlertTriangle, Compass, BookOpen, User } from 'lucide-react';
import { Quest, ValidationResult, QuestType, ViewState, AppSettings, Friend, StoryStep, Notification, DiscoveryResult, TeamMission, UserStats, FeedPost, AppRole, Skill } from './types';
import { useGameLogic } from './hooks/useGameLogic';
import { playSound } from './services/audioService';
// Added missing RECIPES import from constants
import { MOCK_LEADERBOARD, INITIAL_SETTINGS, RECIPES } from './constants';
import { identifyDiscovery } from './services/geminiService';

// Components
import { CameraCapture } from './components/CameraCapture';
import UserProfile from './components/UserProfile';
import CreateQuest from './components/CreateQuest';
import { QuestRadar } from './components/QuestRadar';
import LevelUpModal from './components/LevelUpModal';
import SocialFeed from './components/SocialFeed';
import Wallet from './components/Wallet';
import Onboarding from './components/Onboarding';
import Auth from './components/Auth';
import RoleSelection from './components/RoleSelection';
import StoryPath from './components/StoryPath';
import NotificationCenter from './components/NotificationCenter';
import Settings from './components/Settings';
import QuestDetail from './components/QuestDetail';
import DailyBonusModal from './components/DailyBonusModal';
import Marketplace from './components/Marketplace';
import EditProfileModal from './components/EditProfileModal';
import InventoryModal from './components/InventoryModal';
import Dashboard from './components/Dashboard';
import TopBar from './components/TopBar';
import QuestCompletion from './components/QuestCompletion';
import ActiveQuests from './components/ActiveQuests';
import QuestJournal from './components/QuestJournal';
import TeamView from './components/TeamView';
import Toast from './components/Toast';
import SkillDock from './components/SkillDock';
import RegionSelection from './components/RegionSelection';
import CreateTeam from './components/CreateTeam';
import { useUIStore } from './store/uiStore';

// Lazy Loaded Components
const Oracle = React.lazy(() => import('./components/Oracle'));
const Scanner = React.lazy(() => import('./components/Scanner'));
const CraftingStation = React.lazy(() => import('./components/CraftingStation'));
const ARLens = React.lazy(() => import('./components/ARLens'));
const DuelLobby = React.lazy(() => import('./components/DuelLobby'));
const AgentProfileModal = React.lazy(() => import('./components/AgentProfileModal'));
const TeamChat = React.lazy(() => import('./components/TeamChat'));

interface ErrorBoundaryProps {
  children?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(_error: any): ErrorBoundaryState { 
    return { hasError: true }; 
  }

  componentDidCatch(error: any, errorInfo: any) { 
    console.error("App Error:", error, errorInfo); 
  }

  render() {
    const { children } = (this as any).props;
    if ((this as any).state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-background text-center p-6 text-txt-main">
          <AlertTriangle size={48} className="text-red-500 mb-4" />
          <h2 className="text-xl font-bold mb-2">Something went wrong</h2>
          <p className="text-txt-sub text-sm mb-6">The application encountered an unexpected error.</p>
          <button 
            onClick={() => { window.location.reload(); }} 
            className="px-6 py-3 bg-primary text-white font-bold rounded-xl uppercase tracking-wider shadow-lg"
          >
            Restart App
          </button>
        </div>
      );
    }
    return children;
  }
}

const MemoizedTopBar = memo(TopBar);
const MemoizedDashboard = memo(Dashboard);

export default function App() {
  const { 
    view, changeView, activeQuest, setActiveQuest, activeStoryStep, setActiveStoryStep, 
    completionData, setCompletionData, discoveryContext, setDiscoveryContext, 
    editingQuest, setEditingQuest, scannerMode, setScannerMode, 
    activeModals, openModal, closeModal, activeToast, setToast, inspectedAgent, 
    isCameraOpen, setIsCameraOpen, isTeamContribution, setIsTeamContribution
  } = useUIStore();

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('questLens_settings');
    return saved ? JSON.parse(saved) : INITIAL_SETTINGS;
  });

  const {
    stats, setStats, quests: personalizedQuests, isRefreshing, refreshAIQuests,
    team, posts, setPosts, notifications, processQuestCompletion, handleDiscovery, handleCrafting,
    handleSocialAction, handleUseSkill, handleCancelSkill,
    addNotification, likePost, commentPost, updateTeamMission, cancelTeamMission, contributeToTeamMission,
    claimDailyBonus, handlePurchase, handleUseItem, handleEquipItem, respondToTeamInvite, joinTeam, cancelJoinTeam,
    kickMember, handleUpdateProfile, handleUpdateSettings, createTeam
  } = useGameLogic(settings);

  const [isPending, startTransition] = useTransition();

  useEffect(() => { 
    localStorage.setItem('questLens_settings', JSON.stringify(settings));
  }, [settings]);

  // Daily Bonus Check
  useEffect(() => {
    const isAuth = localStorage.getItem('questlens_authenticated') === 'true';
    if (isAuth && view === 'feed') {
        const lastClaim = localStorage.getItem('questlens_last_bonus');
        const today = new Date().toDateString();
        if (lastClaim !== today) {
            openModal('dailyBonus');
        }
    }
  }, [view, openModal]);

  const handleJoinQuest = useCallback((quest: Quest) => {
    const isCompleted = stats.completedQuestIds.includes(quest.id);
    if (!isCompleted && !stats.activeQuestIds.includes(quest.id)) {
      setStats(prev => ({ ...prev, activeQuestIds: [...prev.activeQuestIds, quest.id] }));
    }
    setActiveQuest(quest);
    setActiveStoryStep(null);
    changeView('active-quest');
  }, [stats.completedQuestIds, stats.activeQuestIds, changeView, setStats, setActiveQuest, setActiveStoryStep]);

  const handleOpenNewQuest = useCallback(() => {
    setDiscoveryContext(null);
    setEditingQuest(null);
    changeView('create', true);
  }, [changeView, setDiscoveryContext, setEditingQuest]);

  const handleValidationSuccess = useCallback(async (result: ValidationResult, capturedImage: string) => {
    closeModal('scanner');
    setIsCameraOpen(false);
    
    if (isTeamContribution) {
        const res = contributeToTeamMission(result.confidence);
        setIsTeamContribution(false);
        playSound('success');

        if (res.isComplete) {
            setCompletionData({ 
                result: { success: true, confidence: 100, message: "Discovery Shared! Your team goal is complete.", detectedItems: [] }, 
                image: capturedImage, 
                rewards: { xp: res.personalXP, coins: 50, influence: res.personalInfluence } 
            });
        } else {
            setToast({
                id: `team-${Date.now()}`,
                title: "Contribution Registered",
                message: `Added +${res.amountAdded} progress to team goal.`,
                type: 'success',
                timestamp: 'Now',
                read: false
            });
        }
        return;
    }

    if (scannerMode === 'quest' && activeQuest) {
        const rewards = await processQuestCompletion(activeQuest, activeStoryStep, capturedImage);
        if (rewards?.levelUp) openModal('levelUp');
        playSound('success');
        setCompletionData({ result, image: capturedImage, rewards });
    } else if (scannerMode === 'free') {
        // Handle Free Discovery Logic
        try {
            const discovery = await identifyDiscovery(capturedImage);
            handleDiscovery(discovery, capturedImage, []);
            setCompletionData({
                discovery,
                result: { success: true, confidence: 100, message: discovery.description, detectedItems: [discovery.name] },
                image: capturedImage,
                rewards: { xp: discovery.xpValue, coins: Math.floor(discovery.xpValue / 5) }
            });
        } catch (e) {
            setToast({ id: 'err', title: 'Error', message: 'Could not identify item.', type: 'error', timestamp: 'now', read: false });
        }
    }
  }, [activeQuest, activeStoryStep, processQuestCompletion, handleDiscovery, isTeamContribution, contributeToTeamMission, scannerMode, closeModal, setIsCameraOpen, setIsTeamContribution, setCompletionData, setToast, openModal]);

  const isFullScreenView = useMemo(() => ['oracle', 'ar-lens', 'auth', 'onboarding', 'duel', 'scanner', 'edit-profile', 'role-selection', 'region-selection', 'team-chat', 'create'].includes(view), [view]);
  const showBottomBar = useMemo(() => !isFullScreenView && !['active-quest', 'story-path', 'team', 'settings', 'create', 'market', 'journal', 'my-quests'].includes(view), [isFullScreenView, view]);

  const LoadingFallback = () => (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-background">
      <Loader className="animate-spin text-primary" size={32} />
    </div>
  );

  return (
    <div className={`min-h-screen bg-background text-txt-main relative overflow-hidden flex flex-col ${isFullScreenView ? '' : 'pt-[52px]'} ${showBottomBar ? 'pb-[72px]' : ''}`}>
      {!isFullScreenView && (
        <MemoizedTopBar stats={stats} notifications={notifications} />
      )}

      <main className={`flex-1 relative z-10 overflow-hidden ${isPending ? 'opacity-70' : 'opacity-100'}`}>
        <ErrorBoundary>
          <Suspense fallback={<LoadingFallback />}>
            {view === 'onboarding' && <Onboarding onComplete={() => { localStorage.setItem('questLens_onboarded', 'true'); changeView('auth'); }} />}
            {view === 'auth' && <Auth onAuthenticated={(u) => { localStorage.setItem('questlens_authenticated', 'true'); changeView('role-selection'); }} />}
            {view === 'role-selection' && <RoleSelection username={stats.username} onComplete={(roles) => { setStats(p => ({...p, activeRoles: roles})); changeView('feed'); }} />}
            {view === 'feed' && (
                <MemoizedDashboard 
                    stats={stats} quests={personalizedQuests} filter={'ALL'} setFilter={() => {}} 
                    onJoinQuest={handleJoinQuest} onEditQuest={(q) => { setEditingQuest(q); changeView('create'); }}
                    onRefreshAIQuests={() => refreshAIQuests(true)} isRefreshing={isRefreshing}
                />
            )}
            {view === 'map' && (
                <QuestRadar 
                    quests={personalizedQuests}
                    onQuestSelect={handleJoinQuest}
                    openARLens={() => changeView('ar-lens')}
                    userStats={stats}
                />
            )}
            {view === 'ar-lens' && (
                <ARLens 
                    onClose={() => changeView('map')}
                    quests={personalizedQuests}
                    onQuestSelect={handleJoinQuest}
                    activeBuffs={stats.activeBuffs}
                />
            )}
            {view === 'active-quest' && activeQuest && (
              <QuestDetail quest={activeQuest} isCompleted={stats.completedQuestIds.includes(activeQuest.id)} />
            )}
            {view === 'story-path' && activeQuest && (
                <StoryPath quest={activeQuest} onBack={() => changeView('active-quest')} onStartStep={(step) => { setActiveStoryStep(step); setIsCameraOpen(true); }} />
            )}
            {view === 'my-quests' && (
                <ActiveQuests 
                    allQuests={personalizedQuests} activeQuestIds={stats.activeQuestIds} activeTeamMission={team.activeMission}
                    onBack={() => changeView('feed')} onResume={handleJoinQuest} 
                    onAbandon={(id) => setStats(p => ({ ...p, activeQuestIds: p.activeQuestIds.filter(qid => qid !== id) }))}
                    onAbandonTeamMission={cancelTeamMission}
                />
            )}
            {view === 'profile' && <UserProfile stats={stats} />}
            {view === 'settings' && <Settings settings={settings} stats={stats} onUpdateSettings={setSettings} onUpdateStats={setStats} onBack={() => changeView('profile')} onLogout={() => { localStorage.clear(); window.location.reload(); }} onResetData={() => { localStorage.clear(); window.location.reload(); }} onEditProfile={() => changeView('edit-profile')} />}
            {view === 'edit-profile' && (
                <EditProfileModal 
                    currentStats={stats} 
                    onSave={(updates) => { handleUpdateProfile(updates); changeView('profile'); }} 
                    onClose={() => changeView('settings')}
                    currentCountry={settings.country}
                />
            )}
            {view === 'region-selection' && <RegionSelection settings={settings} stats={stats} onUpdateSettings={handleUpdateSettings} onUpdateStats={setStats} onBack={() => changeView('settings')} />}
            {view === 'social' && (
              <SocialFeed 
                posts={posts} leaderboardEntries={MOCK_LEADERBOARD} currentUserRank={42} friends={stats.friends} team={team} userMaterials={stats.materials} 
                onOpenTeam={() => changeView('team')} onInspectAgent={(agent) => openModal('agentProfile', agent)}
                onLikePost={likePost} onCommentPost={commentPost} outgoingFriendRequests={stats.outgoingFriendRequests}
                onSocialAction={handleSocialAction} onJoinTeamRequest={joinTeam} onCancelTeamRequest={cancelJoinTeam}
                onCreateTeam={() => changeView('create-team')}
              />
            )}
            {view === 'create-team' && (
                <CreateTeam onCreate={(data) => { createTeam(data); changeView('team'); }} onCancel={() => changeView('social')} coinCost={500} userCoins={stats.coins} />
            )}
            {view === 'team' && <TeamView teamData={team} currentUsername={stats.username} onBack={() => changeView('social')} userMaterials={stats.materials} onContribute={() => { setIsTeamContribution(true); setIsCameraOpen(true); }} onOpenTeamChat={() => changeView('team-chat')} allQuests={personalizedQuests} onUpdateMission={updateTeamMission} onKickMember={kickMember} />}
            {view === 'team-chat' && <TeamChat team={team} currentUserId="me" currentUsername={stats.username} currentUserAvatar={stats.avatarSeed} onBack={() => changeView('team')} />}
            {view === 'create' && <CreateQuest userStats={stats} initialData={discoveryContext} editingQuest={editingQuest} onQuestCreated={(q) => { setStats(prev => ({...prev, cachedAiQuests: [...q, ...(prev.cachedAiQuests || [])]})); changeView('feed'); }} onCancel={() => changeView('feed')} />}
            {view === 'journal' && <QuestJournal stats={stats} onBack={() => changeView('profile')} />}
            {view === 'oracle' && <Oracle initialHistory={[]} onUpdateHistory={() => {}} onClose={() => changeView('feed')} />}
            {view === 'wallet' && <Wallet stats={stats} transactions={stats.transactions} onClose={() => changeView('profile')} onGoToShop={() => changeView('market')} />}
            {view === 'market' && <Marketplace userStats={stats} items={personalizedQuests.map(q => ({id: q.id, name: q.title, description: q.description, price: 100, category: 'powerup', image: q.coverImage || ''}))} onBuy={handlePurchase} onBack={() => changeView('wallet')} />}
          </Suspense>
        </ErrorBoundary>
      </main>

      {showBottomBar && (
        <div className="fixed bottom-0 left-0 right-0 h-[68px] bg-background/95 backdrop-blur-xl border-t border-white/5 flex items-center justify-between z-50 pb-safe px-6 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.5)]">
          <button onClick={() => changeView('feed')} className={`flex flex-col items-center gap-1 transition-all duration-300 active:scale-95 ${view === 'feed' ? 'text-primary' : 'text-txt-dim hover:text-txt-sub'}`}>
            <LayoutDashboard size={22} strokeWidth={view === 'feed' ? 2.5 : 2} />
            <span className="text-[9px] font-bold uppercase tracking-widest">Quests</span>
          </button>
          
          <button onClick={() => changeView('map')} className={`flex flex-col items-center gap-1 transition-all duration-300 active:scale-95 ${view === 'map' ? 'text-primary' : 'text-txt-dim hover:text-txt-sub'}`}>
            <MapPin size={22} strokeWidth={view === 'map' ? 2.5 : 2} />
            <span className="text-[9px] font-bold uppercase tracking-widest">Map</span>
          </button>
          
          <button onClick={() => openModal('lensMenu')} className="relative -top-6 group">
             <div className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg shadow-primary/30 transition-transform duration-300 group-active:scale-90 ${activeModals.has('lensMenu') ? 'bg-white text-primary' : 'bg-primary text-white'}`}>
                <Scan size={24} strokeWidth={2.5} />
             </div>
             <span className="text-[9px] font-bold uppercase tracking-widest absolute -bottom-4 left-1/2 -translate-x-1/2 text-txt-dim group-hover:text-primary transition-colors whitespace-nowrap">Start Scan</span>
          </button>
          
          <button onClick={() => changeView('social')} className={`flex flex-col items-center gap-1 transition-all duration-300 active:scale-95 ${view === 'social' ? 'text-primary' : 'text-txt-dim hover:text-txt-sub'}`}>
            <Users size={22} strokeWidth={view === 'social' ? 2.5 : 2} />
            <span className="text-[9px] font-bold uppercase tracking-widest">Friends</span>
          </button>
          
          <button onClick={() => changeView('profile')} className={`flex flex-col items-center gap-1 transition-all duration-300 active:scale-95 ${view === 'profile' ? 'text-primary' : 'text-txt-dim hover:text-txt-sub'}`}>
            <User size={22} strokeWidth={view === 'profile' ? 2.5 : 2} />
            <span className="text-[9px] font-bold uppercase tracking-widest">Profile</span>
          </button>
        </div>
      )}

      {activeModals.has('lensMenu') && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-in fade-in" onClick={() => closeModal('lensMenu')}>
            <div className="absolute bottom-28 left-1/2 -translate-x-1/2 flex flex-col gap-3 w-full px-8 max-w-sm">
                <button onClick={(e) => { e.stopPropagation(); handleOpenNewQuest(); closeModal('lensMenu'); }} className="w-full h-16 bg-gradient-to-r from-primary to-indigo-600 rounded-3xl flex items-center justify-between px-6 text-white font-black text-xs uppercase tracking-widest shadow-2xl active:scale-95 transition-all"><span>Create Quest</span><Sparkles size={20} /></button>
                <button onClick={(e) => { e.stopPropagation(); setScannerMode('free'); setIsCameraOpen(true); closeModal('lensMenu'); }} className="w-full h-16 bg-surface border border-white/10 rounded-3xl flex items-center justify-between px-6 text-txt-main font-black text-xs uppercase tracking-widest shadow-2xl active:scale-95 transition-all hover:bg-white/5"><span>Start Scan</span><Scan size={20} /></button>
            </div>
        </div>
      )}

      {activeModals.has('skills') && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-6" onClick={() => closeModal('skills')}>
              <div className="absolute inset-0 bg-black/60 backdrop-blur-md animate-in fade-in duration-300"></div>
              <div className="w-full max-w-[340px] bg-surface border border-ln-base rounded-[2.5rem] shadow-2xl relative z-10 overflow-hidden animate-in zoom-in-95 duration-300" onClick={e => e.stopPropagation()}>
                  <div className="p-6 pb-2 flex justify-between items-center">
                    <h3 className="text-sm font-bold text-txt-main uppercase tracking-widest flex items-center gap-2"><Zap size={16} className="text-primary fill-primary" /> Abilities</h3>
                    <button onClick={() => closeModal('skills')} className="p-2 bg-glass rounded-full text-txt-dim hover:text-txt-main transition-all border border-ln-base"><X size={18} /></button>
                  </div>
                  <div className="p-6 pt-2">
                      <SkillDock activeRoles={stats.activeRoles} cooldowns={stats.skillCooldowns} onUseSkill={handleUseSkill} onCancelSkill={handleCancelSkill} />
                  </div>
              </div>
          </div>
      )}

      {activeModals.has('dailyBonus') && <DailyBonusModal streak={stats.streak} onClaim={claimDailyBonus} onClose={() => closeModal('dailyBonus')} />}
      {activeModals.has('levelUp') && <LevelUpModal newStats={stats} onClose={() => closeModal('levelUp')} />}
      {activeModals.has('inventory') && <InventoryModal userStats={stats} onUseItem={handleUseItem} onEquipItem={handleEquipItem} onOpenCrafting={() => { closeModal('inventory'); openModal('crafting'); }} onClose={() => closeModal('inventory')} />}
      {activeModals.has('notifications') && <NotificationCenter notifications={notifications} onClose={() => closeModal('notifications')} onClear={() => {}} onMarkRead={() => {}} onAcceptInvite={(id) => respondToTeamInvite(id, true)} onDeclineInvite={(id) => respondToTeamInvite(id, false)} />}
      {activeModals.has('agentProfile') && inspectedAgent && <AgentProfileModal agent={inspectedAgent} onClose={() => closeModal('agentProfile')} onAddFriend={() => handleSocialAction('send_request', inspectedAgent.id)} onDuel={() => changeView('duel')} onChat={() => {}} onCancelRequest={() => handleSocialAction('cancel_request', inspectedAgent.id)} />}
      {/* Fixed: RECIPES constant now correctly imported */}
      {activeModals.has('crafting') && <CraftingStation stats={stats} recipes={RECIPES} items={personalizedQuests.map(q => ({id: q.id, name: q.title, description: q.description, price: 100, category: 'powerup', image: q.coverImage || ''}))} onCraft={handleCrafting} onClose={() => closeModal('crafting')} />}

      {isCameraOpen && <CameraCapture objective={scannerMode === 'free' ? "Anything interesting" : (activeStoryStep?.imagePrompt || activeQuest?.imagePrompt || "Item")} onClose={() => setIsCameraOpen(false)} onSuccess={handleValidationSuccess} userStats={stats} />}
      
      {completionData && (
          <QuestCompletion 
            quest={completionData.discovery ? null : activeQuest} 
            discovery={completionData.discovery}
            validation={completionData.result} 
            capturedImage={completionData.image} 
            rewards={completionData.rewards} 
            onShare={(caption) => {
                const newPost: FeedPost = {
                    id: `post-${Date.now()}`,
                    userId: 'me',
                    username: stats.username,
                    avatarSeed: stats.avatarSeed,
                    questTitle: completionData.discovery?.name || activeQuest?.title || "Discovery",
                    caption,
                    image: completionData.image,
                    likes: 0,
                    isLiked: false,
                    timeAgo: 'Just now',
                    userRank: stats.rank
                };
                setPosts([newPost, ...posts]);
                setCompletionData(null);
                setToast({ id: 'share', title: 'Shared', message: 'Discovery posted to community feed.', type: 'success', timestamp: 'now', read: false });
            }} 
            onClose={() => setCompletionData(null)} 
            activeRoles={stats.activeRoles} 
          />
      )}
      
      <Toast notification={activeToast} onClose={() => setToast(null)} />
    </div>
  );
}
