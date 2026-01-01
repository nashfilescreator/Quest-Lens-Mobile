
import { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  UserStats, AppSettings, Quest, MarketItem, Recipe, ActiveBuff, Transaction, JournalEntry, Artifact, Notification, Skill, DiscoveryResult
} from '../types';
import { INITIAL_STATS, INITIAL_SETTINGS, MARKET_ITEMS, RECIPES, MATERIALS } from '../constants';
import { useQuestSystem } from './useQuestSystem';
import { useSocialSystem } from './useSocialSystem';
import { playSound } from '../services/audioService';

const STORAGE_KEY = 'questlens_user_profile';

export const useGameLogic = (settings: AppSettings, userId?: string) => {
  const [stats, setStats] = useState<UserStats>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
    return { 
      ...INITIAL_STATS, 
      transactions: [], 
      journal: [], 
      artifacts: [], 
      settings: settings || INITIAL_SETTINGS 
    };
  });

  const [loading, setLoading] = useState(false);
  const [oracleHistory, setOracleHistory] = useState<any[]>([]);
  const [marketItems] = useState<MarketItem[]>(MARKET_ITEMS);
  const [recipes] = useState<Recipe[]>(RECIPES);

  // Sync to local storage whenever stats change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  }, [stats]);

  // Buff Expiry Checker
  useEffect(() => {
    const interval = setInterval(() => {
        const now = Date.now();
        if (stats.activeBuffs.some(b => b.expiresAt < now)) {
            const validBuffs = stats.activeBuffs.filter(b => b.expiresAt >= now);
            setStats(prev => ({ ...prev, activeBuffs: validBuffs }));
        }
    }, 5000);
    return () => clearInterval(interval);
  }, [stats.activeBuffs]);

  const addNotification = useCallback(async (title: string, message: string, type: any) => {
      const newNotif: Notification = {
          id: `notif-${Date.now()}`,
          title, message, type, 
          timestamp: 'Just now', 
          read: false
      };
      setStats(prev => ({
          ...prev,
          notifications: [newNotif, ...(prev.notifications || [])]
      }));
  }, []);

  const {
    team, setTeam, posts, setPosts, leaderboard, globalTeams, notifications, friendRequests,
    handleSocialAction, likePost, commentPost, updateTeamMission, cancelTeamMission,
    contributeToTeamMission, createTeam, joinTeam, manageTeamRequest, respondToTeamInvite, userRank, kickMember,
    cancelJoinTeam
  } = useSocialSystem(stats, setStats, userId);

  const { 
    quests, setQuests, worldEvents, isRefreshing, refreshAIQuests, processQuestCompletion, createQuest, updateQuest
  } = useQuestSystem(stats, setStats, stats.settings, addNotification, userId);

  const handleUpdateSettings = useCallback(async (newSettings: AppSettings) => {
    setStats(prev => ({ ...prev, settings: newSettings }));
  }, []);

  const handleUpdateProfile = useCallback(async (updatedStats: Partial<UserStats>) => {
    setStats(prev => ({ ...prev, ...updatedStats }));
  }, []);

  /* Implemented handleDiscovery for free-roam scanner mode */
  const handleDiscovery = useCallback((res: DiscoveryResult, img: string, mats: any[]) => {
      const newArtifact: Artifact = {
          id: `art-${Date.now()}`,
          name: res.name,
          description: res.description,
          image: img,
          rarity: res.rarity,
          discoveredAt: new Date().toLocaleDateString(),
          xpValue: res.xpValue
      };
      setStats(prev => ({
          ...prev,
          xp: prev.xp + res.xpValue,
          artifacts: [newArtifact, ...(prev.artifacts || [])]
      }));
      addNotification("Discovery Logged", `You found a ${res.rarity} artifact: ${res.name}`, "success");
  }, [addNotification]);

  /* Implemented handleCrafting for crafting station */
  const handleCrafting = useCallback((recipe: Recipe) => {
    setStats(prev => {
        const newMaterials = [...prev.materials];
        recipe.ingredients.forEach(ing => {
            const idx = newMaterials.findIndex(m => m.id === ing.materialId);
            if (idx > -1) newMaterials[idx].count -= ing.count;
        });
        return {
            ...prev,
            materials: newMaterials,
            inventory: [...prev.inventory, recipe.resultItemId]
        };
    });
    addNotification("Item Crafted", `You created ${recipe.name}!`, "success");
  }, [addNotification]);

  const handleUseSkill = useCallback((skill: Skill) => {
      const now = Date.now();
      if ((stats.skillCooldowns[skill.id] || 0) > now) return;

      let type: ActiveBuff['type'] = 'xp_multiplier';
      let value = 1.5;
      let duration = 300 * 1000;

      if (skill.id === 'sk_deep_scan') { type = 'radar_boost'; value = 2.0; }
      if (skill.id === 'sk_adrenaline') { type = 'combat_stim'; value = 1.25; }
      if (skill.id === 'sk_viral') { type = 'influence_bonus'; value = 2.0; }
      if (skill.id === 'sk_focus') { type = 'xp_multiplier'; value = 1.5; }

      const newBuff: ActiveBuff = {
          id: `skill-${skill.id}-${now}`,
          name: skill.name,
          type,
          value,
          expiresAt: now + duration,
          icon: skill.icon
      };

      setStats(prev => ({
          ...prev,
          activeBuffs: [...prev.activeBuffs, newBuff],
          skillCooldowns: { ...prev.skillCooldowns, [skill.id]: now + (skill.cooldown * 1000) }
      }));
      playSound('hero');
  }, [stats.skillCooldowns]);

  const handleCancelSkill = useCallback((skillId: string) => {
      // In this app, skills can't be cancelled once cast, but we could implement it
  }, []);

  const claimDailyBonus = useCallback(async (reward: { type: 'coins' | 'xp'; value: number }) => {
    setStats(prev => ({
      ...prev,
      coins: reward.type === 'coins' ? prev.coins + reward.value : prev.coins,
      xp: reward.type === 'xp' ? prev.xp + reward.value : prev.xp,
      streak: (prev.streak || 0) + 1
    }));
    localStorage.setItem('questlens_last_bonus', new Date().toDateString());
    playSound('hero');
  }, [setStats]);

  const handleUseItem = useCallback(async (itemId: string) => {
    const item = marketItems.find(i => i.id === itemId);
    if (!item) return;

    let newBuff: ActiveBuff | null = null;
    if (itemId === 'boost_xp') {
        newBuff = {
            id: `buff-${Date.now()}`,
            name: "Double XP",
            type: 'xp_multiplier',
            value: 2.0,
            expiresAt: Date.now() + (3600 * 1000),
            icon: 'Zap'
        };
    }

    setStats(prev => {
        const inventory = [...prev.inventory];
        const index = inventory.indexOf(itemId);
        if (index === -1) return prev;

        inventory.splice(index, 1);
        return {
            ...prev,
            inventory,
            activeBuffs: newBuff ? [...prev.activeBuffs, newBuff] : prev.activeBuffs
        };
    });
    playSound('success');
  }, [marketItems]);

  const handleEquipItem = useCallback(async (itemId: string) => {
      setStats(prev => ({ ...prev, equippedFrame: itemId }));
      playSound('click');
  }, []);

  const handleWithdraw = useCallback(async (amount: number) => {
      if (stats.coins < amount) return;
      const tx: Transaction = {
          id: `tx-${Date.now()}`,
          amount, type: 'spend', source: 'Withdrawal to Account', date: new Date().toLocaleDateString()
      };
      setStats(prev => ({
          ...prev,
          coins: prev.coins - amount,
          transactions: [tx, ...(prev.transactions || [])]
      }));
      playSound('success');
  }, [stats.coins]);

  const handlePurchase = useCallback(async (item: MarketItem) => {
      if (stats.coins < item.price) return;
      const tx: Transaction = {
          id: `tx-${Date.now()}`,
          amount: item.price, type: 'spend', source: item.name, date: new Date().toLocaleDateString()
      };
      setStats(prev => ({
          ...prev,
          coins: prev.coins - item.price,
          inventory: [...prev.inventory, item.id],
          transactions: [tx, ...(prev.transactions || [])]
      }));
      playSound('success');
  }, [stats.coins]);

  const markNotificationRead = useCallback((id: string) => {
    setStats(prev => ({
      ...prev,
      notifications: (prev.notifications || []).map(n => n.id === id ? { ...n, read: true } : n)
    }));
  }, []);

  const clearNotifications = useCallback(() => {
    setStats(prev => ({ ...prev, notifications: [] }));
  }, []);

  /* Implemented setNotifications setter */
  const setNotifications = useCallback((notifs: Notification[]) => {
      setStats(prev => ({ ...prev, notifications: notifs }));
  }, []);

  return useMemo(() => ({
    stats, setStats, quests, setQuests, worldEvents, isRefreshing, refreshAIQuests,
    team, setTeam, posts, setPosts, leaderboard, globalTeams, notifications: stats.notifications, markNotificationRead, clearNotifications, setNotifications, friendRequests,
    processQuestCompletion, handleDiscovery, handleCrafting, handleSocialAction, likePost, commentPost, updateTeamMission, 
    cancelTeamMission, contributeToTeamMission, createTeam, joinTeam, manageTeamRequest, 
    handlePurchase, handleWithdraw, claimDailyBonus, loading, createQuest, updateQuest,
    oracleHistory, updateOracleHistory: (history: any[]) => setOracleHistory(history), respondToTeamInvite,
    handleUseItem, handleEquipItem, handleUpdateProfile, handleUpdateSettings, userRank, kickMember,
    marketItems, recipes, handleUseSkill, handleCancelSkill, cancelJoinTeam, addNotification
  }), [stats, quests, setQuests, worldEvents, isRefreshing, team, setTeam, posts, leaderboard, globalTeams, stats.notifications, markNotificationRead, clearNotifications, setNotifications, friendRequests, loading, userRank, marketItems, recipes, handleUpdateSettings, handleUpdateProfile, handleSocialAction, likePost, commentPost, updateTeamMission, cancelTeamMission, contributeToTeamMission, createTeam, joinTeam, manageTeamRequest, handlePurchase, handleWithdraw, claimDailyBonus, respondToTeamInvite, handleUseItem, handleEquipItem, kickMember, handleUseSkill, handleCancelSkill, cancelJoinTeam, addNotification]);
};
