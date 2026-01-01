
import React, { useState, useCallback, useMemo } from 'react';
import { Quest, UserStats, StoryStep, AppSettings, AppRole, QuestType, WorldEvent, Material } from '../types';
import { generateAIQuests } from '../services/geminiService';
import { calculateQuestRewards } from '../services/rewardService';
import { MATERIALS } from '../constants';

const CACHE_TTL = 30 * 60 * 1000;

export const useQuestSystem = (
  stats: UserStats, 
  setStats: React.Dispatch<React.SetStateAction<UserStats>>,
  settings: AppSettings,
  addNotification: (t: string, m: string, y: any) => void,
  userId?: string
) => {
  const [communityQuests, setCommunityQuests] = useState<Quest[]>([]);
  const [worldEvents, setWorldEvents] = useState<WorldEvent[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const allQuests = useMemo(() => [...(stats.cachedAiQuests || []), ...communityQuests], [stats.cachedAiQuests, communityQuests]);

  const personalizedQuests = useMemo(() => {
    if (!stats || !stats.roleAffinity) return allQuests;
    const dominantRole = (Object.keys(stats.roleAffinity) as AppRole[]).reduce((a, b) => 
        (stats.roleAffinity[a as AppRole] || 0) > (stats.roleAffinity[b as AppRole] || 0) ? a : b, 'Explorer' as AppRole
    );

    return [...allQuests].sort((a, b) => {
        let scoreA = 0, scoreB = 0;
        if (stats.completedQuestIds?.includes(a.id)) scoreA -= 20000;
        if (stats.completedQuestIds?.includes(b.id)) scoreB -= 20000;
        
        // Boost for matching user's active roles
        if (a.roleTags?.some(tag => stats.activeRoles?.includes(tag as AppRole))) scoreA += 5000;
        if (b.roleTags?.some(tag => stats.activeRoles?.includes(tag as AppRole))) scoreB += 5000;
        
        // Dominant role affinity boost
        if (a.roleTags?.includes(dominantRole)) scoreA += 2000;
        if (b.roleTags?.includes(dominantRole)) scoreB += 2000;
        
        // Prefer diverse types
        if (a.type === QuestType.STORY) scoreA += 1000;
        if (b.type === QuestType.STORY) scoreB += 1000;
        
        return scoreB - scoreA;
    });
  }, [allQuests, stats]);

  const refreshAIQuests = useCallback(async (force: boolean = false) => {
    if (isRefreshing || !stats) return;
    const now = Date.now();
    if (!force && (now - (stats.lastAiQuestSync || 0) < CACHE_TTL)) return;
    setIsRefreshing(true);
    
    try {
      const prompt = `Generate a fresh mix of neighborhood exploration missions. Focus on ${stats.rolePreferences.Explorer.terrain} environments. ${stats.activeRoles.includes('Student') ? `Tailor academic content for ${stats.rolePreferences.Student.academicLevel} level.` : ''}`;
      
      const newQuests = await generateAIQuests(
        prompt, 
        settings.dailyQuestLimit, 
        stats.rolePreferences, 
        settings,
        stats.activeRoles
      );
      
      if (newQuests?.length > 0) {
        // Keep active quests in the cache
        const activeCache = (stats.cachedAiQuests || []).filter(q => stats.activeQuestIds?.includes(q.id));
        const finalQuests = [...newQuests, ...activeCache].slice(0, 40);
        
        setStats(prev => ({ 
            ...prev, 
            cachedAiQuests: finalQuests, 
            lastAiQuestSync: now 
        }));
        
        addNotification("New Missions!", `Found ${newQuests.length} new things to discover in your area.`, "success");
      }
    } catch (error) { 
        addNotification("Sync Error", "Could not refresh local missions.", "warning"); 
    } finally { 
        setIsRefreshing(false); 
    }
  }, [isRefreshing, stats, settings, addNotification, setStats]);

  const processQuestCompletion = useCallback(async (quest: Quest, storyStep?: StoryStep | null, capturedImage?: string) => {
    if (!stats) return;
    const rewards = calculateQuestRewards(stats, quest, storyStep);
    
    const dropTable = [
        { id: 'mat_scrap', chance: 0.7 },
        { id: 'mat_neon', chance: 0.3 },
        { id: 'mat_chip', chance: 0.1 },
        { id: 'mat_core', chance: 0.02 }
    ];
    const droppedMaterials: string[] = [];
    dropTable.forEach(item => {
        if (Math.random() < item.chance) droppedMaterials.push(item.id);
    });

    if (capturedImage) {
        const entry = {
            id: `entry-${Date.now()}`,
            questTitle: storyStep ? `${quest.title}: ${storyStep.title}` : quest.title,
            image: capturedImage,
            date: new Date().toLocaleDateString(),
            rewards: { xp: rewards.xp, coins: rewards.coins, sxp: rewards.studyXp, influence: rewards.influence }
        };

        const isFinalStep = !quest.storyLine || (storyStep && storyStep.id === quest.storyLine.length);
        
        setStats(prev => {
            const newAffinity = { ...prev.roleAffinity };
            quest.roleTags.forEach(role => {
                newAffinity[role as AppRole] = (newAffinity[role as AppRole] || 0) + Math.floor(rewards.xp * 0.2);
            });

            const updatedMaterials = [...prev.materials];
            droppedMaterials.forEach(mid => {
                const idx = updatedMaterials.findIndex(m => m.id === mid);
                if (idx > -1) updatedMaterials[idx].count += 1;
                else {
                    const baseMat = MATERIALS.find(bm => bm.id === mid);
                    if (baseMat) updatedMaterials.push({ ...baseMat, count: 1 });
                }
            });

            return {
                ...prev,
                xp: prev.xp + rewards.xp,
                studyXp: prev.studyXp + (rewards.studyXp || 0),
                coins: prev.coins + rewards.coins,
                influence: prev.influence + (rewards.influence || 0),
                level: rewards.newLevel,
                materials: updatedMaterials,
                roleAffinity: newAffinity,
                journal: [entry, ...prev.journal],
                completedQuestIds: isFinalStep ? [...prev.completedQuestIds, quest.id] : prev.completedQuestIds,
                activeQuestIds: isFinalStep ? prev.activeQuestIds.filter(id => id !== quest.id) : prev.activeQuestIds
            };
        });
        
        if (droppedMaterials.length > 0) {
            addNotification("Discovery Logged", `You collected ${droppedMaterials.length} new items from this discovery.`, "success");
        }
    }

    return rewards;
  }, [stats, setStats, addNotification]);

  return { 
      quests: personalizedQuests, 
      setQuests: setCommunityQuests,
      worldEvents, 
      isRefreshing, 
      refreshAIQuests, 
      processQuestCompletion, 
      createQuest: async (q: Quest) => { setCommunityQuests(p => [q, ...p]); }, 
      updateQuest: async (q: Quest) => { setCommunityQuests(p => p.map(it => it.id === q.id ? q : it)); } 
  };
};
