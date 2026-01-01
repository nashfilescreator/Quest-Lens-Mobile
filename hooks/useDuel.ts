import { useState, useCallback, useEffect } from 'react';
import { UserStats } from '../types';

export const useDuel = (matchId: string | null, userId: string | undefined, stats: UserStats) => {
  const [matchState, setMatchState] = useState<'waiting' | 'active' | 'concluded' | null>(null);
  const [opponent, setOpponent] = useState<any>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [isMatchReady, setIsMatchReady] = useState(false);

  useEffect(() => {
    if (matchId) {
        setMatchState('active');
        setIsMatchReady(true);
        setOpponent({
            id: 'mock-rival',
            username: 'Rival_Explorer',
            avatarSeed: 'Mock'
        });
    } else {
        setMatchState(null);
        setIsMatchReady(false);
    }
  }, [matchId]);

  const reportVictory = useCallback(async () => {
    setWinner(userId || 'me');
    setMatchState('concluded');
  }, [userId]);

  return { matchState, opponent, winner, isMatchReady, reportVictory };
};
