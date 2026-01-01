
import React, { useState, useCallback, useMemo } from 'react';
import { Team, FeedPost, Notification, Friend, UserStats, LeaderboardEntry, Material } from '../types';
import { INITIAL_TEAM, MOCK_LEADERBOARD } from '../constants';
import { playSound } from '../services/audioService';

const MOCK_GLOBAL_TEAMS = [
    { id: 'gt1', name: 'Park Rangers', rank: 1, activity: 'High', members: 142, icon: 'https://image.pollinations.ai/prompt/nature%20landscape%20team%20logo?nologo=true' },
    { id: 'gt2', name: 'Sunset Explorers', rank: 2, activity: 'Medium', members: 89, icon: 'https://image.pollinations.ai/prompt/sunset%20orange%20gradient%20team%20logo?nologo=true' },
    { id: 'gt3', name: 'Valley Hikers', rank: 3, activity: 'High', members: 215, icon: 'https://image.pollinations.ai/prompt/green%20mountain%20team%20logo?nologo=true' },
];

export const useSocialSystem = (
  stats: UserStats,
  setStats: React.Dispatch<React.SetStateAction<UserStats>>,
  userId?: string
) => {
  const [team, setTeam] = useState<Team>(() => {
      const saved = localStorage.getItem('questlens_user_team');
      return saved ? JSON.parse(saved) : INITIAL_TEAM;
  });

  const [posts, setPosts] = useState<FeedPost[]>(() => {
      const saved = localStorage.getItem('questlens_feed_posts');
      return saved ? JSON.parse(saved) : [
          { id: 'p1', userId: 'u2', username: 'Pixel_Finder', avatarSeed: 'Pixel', questTitle: 'Ancient Oak', caption: 'Found this while hiking!', image: 'https://images.unsplash.com/photo-1542273917363-3b1817f69a2d?auto=format&fit=crop&q=80&w=800', likes: 12, isLiked: false, timeAgo: '2h ago', userRank: 'Explorer' }
      ];
  });

  const [pendingTeamRequests, setPendingTeamRequests] = useState<string[]>([]);

  const friendRequests = useMemo(() => [
    { id: 'req1', userId: 'd2', username: 'MapMaster', avatarSeed: 'Bit', level: 12 }
  ], []);

  const manageTeamRequest = useCallback((requestId: string, accept: boolean) => {
      playSound(accept ? 'success' : 'click');
  }, []);

  const saveTeam = (newTeam: Team) => {
      setTeam(newTeam);
      localStorage.setItem('questlens_user_team', JSON.stringify(newTeam));
  };

  const handleSocialAction = useCallback(async (action: string, targetId: string) => {
    switch (action) {
      case 'send_request':
        setStats(prev => ({ ...prev, outgoingFriendRequests: [...(prev.outgoingFriendRequests || []), targetId] }));
        break;
      case 'cancel_request':
        setStats(prev => ({ ...prev, outgoingFriendRequests: (prev.outgoingFriendRequests || []).filter(id => id !== targetId) }));
        break;
      case 'accept_request':
        const newFriend: Friend = { id: targetId, username: 'Explorer_' + targetId.substring(0, 4), avatarSeed: targetId, status: 'online', rank: 'Expert' };
        setStats(prev => ({ ...prev, friends: [newFriend, ...prev.friends] }));
        playSound('success');
        break;
      case 'decline_request':
        playSound('click');
        break;
    }
  }, [setStats]);

  const likePost = useCallback(async (postId: string) => {
    setPosts(prev => {
        const next = prev.map(p => p.id === postId ? { ...p, likes: p.isLiked ? p.likes - 1 : p.likes + 1, isLiked: !p.isLiked } : p);
        localStorage.setItem('questlens_feed_posts', JSON.stringify(next));
        return next;
    });
    playSound('click');
  }, []);

  const commentPost = useCallback(async (postId: string, text: string) => {
      setPosts(prev => {
          const next = prev.map(p => p.id === postId ? { 
              ...p, 
              comments: [...(p.comments || []), { id: `c-${Date.now()}`, username: stats.username, text, timeAgo: 'Just now' }] 
          } : p);
          localStorage.setItem('questlens_feed_posts', JSON.stringify(next));
          return next;
      });
      playSound('click');
  }, [stats.username]);

  const createTeam = useCallback((data: any) => {
      const newTeam: Team = {
          id: `team-${Date.now()}`,
          name: data.name,
          description: data.description,
          avatar: data.avatar,
          members: [{ id: 'me', name: stats.username, avatar: stats.avatarSeed, role: 'leader' }],
          rank: 999,
          totalXp: 0,
          joinRequests: []
      };
      saveTeam(newTeam);
      setStats(prev => ({ ...prev, currentTeamId: newTeam.id }));
      playSound('hero');
  }, [stats.username, stats.avatarSeed, setStats]);

  const contributeToTeamMission = useCallback((confidence: number) => {
      if (!team.activeMission) return { amountAdded: 0, isComplete: false, personalXP: 0, teamReward: 0, personalInfluence: 0 };
      
      const amount = Math.ceil(confidence * 5);
      const isComplete = (team.activeMission.currentAmount + amount) >= team.activeMission.targetAmount;
      
      const updatedMission = {
          ...team.activeMission,
          currentAmount: team.activeMission.currentAmount + amount
      };

      if (isComplete) {
          saveTeam({ ...team, activeMission: undefined, totalXp: team.totalXp + team.activeMission.rewardXp });
          return { amountAdded: amount, isComplete: true, personalXP: 250, teamReward: updatedMission.rewardXp, personalInfluence: 50 };
      } else {
          saveTeam({ ...team, activeMission: updatedMission });
          return { amountAdded: amount, isComplete: false, personalXP: 50, teamReward: 0, personalInfluence: 10 };
      }
  }, [team]);

  const joinTeam = useCallback((teamId: string) => {
      setPendingTeamRequests(prev => [...prev, teamId]);
      playSound('open');
  }, []);

  const respondToTeamInvite = useCallback((teamId: string, accept: boolean) => {
      if (accept) {
          const targetTeam = MOCK_GLOBAL_TEAMS.find(t => t.id === teamId);
          const newTeam: Team = {
              id: teamId,
              name: targetTeam?.name || 'New Community',
              description: 'Exploring neighbors together.',
              avatar: targetTeam?.icon || '',
              members: [
                  { id: 'leader', name: 'Local_Guide', avatar: 'Felix', role: 'leader' },
                  { id: 'me', name: stats.username, avatar: stats.avatarSeed, role: 'member' }
              ],
              rank: targetTeam?.rank || 50,
              totalXp: 12500,
              joinRequests: []
          };
          saveTeam(newTeam);
          setStats(prev => ({ 
              ...prev, 
              currentTeamId: teamId,
              notifications: prev.notifications.filter(n => n.actionPayload?.teamId !== teamId)
          }));
          playSound('hero');
      } else {
          setStats(prev => ({ 
              ...prev, 
              notifications: prev.notifications.filter(n => n.actionPayload?.teamId !== teamId)
          }));
      }
  }, [stats, setStats]);

  return {
    team, setTeam, posts, setPosts, 
    leaderboard: MOCK_LEADERBOARD, 
    globalTeams: MOCK_GLOBAL_TEAMS.map(t => ({ ...t, isPending: pendingTeamRequests.includes(t.id) })), 
    notifications: stats.notifications, 
    friendRequests,
    manageTeamRequest,
    userRank: 42,
    handleSocialAction, likePost, commentPost,
    updateTeamMission: (mission: any) => saveTeam({ ...team, activeMission: mission }), 
    cancelTeamMission: () => saveTeam({ ...team, activeMission: undefined }), 
    contributeToTeamMission, 
    createTeam, 
    joinTeam,
    cancelJoinTeam: (teamId: string) => setPendingTeamRequests(prev => prev.filter(id => id !== teamId)),
    respondToTeamInvite, 
    kickMember: (memberId: string) => saveTeam({ ...team, members: team.members.filter(m => m.id !== memberId) })
  };
};
