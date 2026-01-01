import React, { useState, useEffect } from 'react';
import { Quest, QuestType, QuestDifficulty } from '../types';
import { Swords, Loader, Zap } from 'lucide-react';
import { playSound } from '../services/audioService';

interface DuelLobbyProps {
  onStartDuel: (quest: Quest, opponent: any, matchId: string) => void;
  onCancel: () => void;
  currentUser?: { id: string; username: string; avatarSeed: string; level: number; rank: string };
}

const DuelLobby: React.FC<DuelLobbyProps> = ({ onStartDuel, onCancel, currentUser }) => {
  const [state, setState] = useState<'idle' | 'searching' | 'found'>('idle');
  const [opponent, setOpponent] = useState<any | null>(null);
  const [timer, setTimer] = useState(3);

  const startSearch = () => {
    setState('searching');
    playSound('click');

    // Simulate matchmaking
    setTimeout(() => {
        setOpponent({
            id: 'mock-rival',
            username: 'ShadowExplorer',
            avatarSeed: 'Shadow',
            rank: 'Master'
        });
        setState('found');
        playSound('hero');
    }, 2500);
  };

  useEffect(() => {
    if (state === 'found' && opponent) {
      const interval = setInterval(() => {
        setTimer(prev => {
          if (prev <= 1) {
            clearInterval(interval);
            const duelQuest: Quest = {
                id: `duel-${Date.now()}`,
                title: "Flash Target",
                description: "Be the first to secure the target!",
                type: QuestType.COMPETITIVE,
                difficulty: QuestDifficulty.HARD,
                xpReward: 200,
                coinReward: 100, 
                imagePrompt: "A colorful container", 
                coverImage: "https://image.pollinations.ai/prompt/bright%20neon%20tech%20arena%20photography?nologo=true",
                roleTags: ['Competitor'],
                difficultyTier: 4
            };
            onStartDuel(duelQuest, opponent, `mock-match-${Date.now()}`);
            return 0;
          }
          playSound('click');
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [state, onStartDuel, opponent]);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-background font-sans overflow-hidden">
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-8">
        {state === 'idle' && (
          <div className="w-full max-w-sm space-y-10 text-center animate-in zoom-in duration-500">
             <div className="w-24 h-24 mx-auto bg-primary rounded-3xl flex items-center justify-center shadow-2xl border border-white/20"><Swords size={44} className="text-white" /></div>
             <h1 className="text-4xl font-display font-bold text-white uppercase tracking-tighter">Photo Challenge</h1>
             <p className="text-txt-sub text-sm">Compete to find the item first.</p>
             <button onClick={startSearch} className="w-full py-5 bg-white text-black font-black uppercase tracking-widest rounded-2xl shadow-xl hover:scale-[1.02] active:scale-95 transition-all">Find Opponent</button>
          </div>
        )}

        {state === 'searching' && (
           <div className="flex flex-col items-center gap-8 animate-pulse">
              <div className="w-32 h-32 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
              <p className="font-bold text-primary uppercase tracking-[0.3em]">Looking for players...</p>
              <button onClick={onCancel} className="text-txt-dim text-xs uppercase font-bold tracking-widest mt-10 hover:text-white">Cancel</button>
           </div>
        )}

        {state === 'found' && opponent && (
           <div className="flex flex-col items-center gap-12 animate-in fade-in zoom-in duration-500">
              <div className="flex items-center gap-6">
                 <div className="flex flex-col items-center gap-3">
                    <div className="w-24 h-24 rounded-full border-4 border-primary overflow-hidden bg-surface">
                        <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser?.avatarSeed}`} alt="Me" className="w-full h-full" />
                    </div>
                    <span className="text-xs font-bold text-white uppercase tracking-widest">You</span>
                 </div>
                 <div className="text-4xl font-display font-black text-primary opacity-50 italic">VS</div>
                 <div className="flex flex-col items-center gap-3">
                    <div className="w-24 h-24 rounded-full border-4 border-secondary overflow-hidden bg-surface">
                        <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${opponent.avatarSeed}`} alt="Them" className="w-full h-full" />
                    </div>
                    <span className="text-xs font-bold text-white uppercase tracking-widest">{opponent.username}</span>
                 </div>
              </div>
              <div className="text-6xl font-display font-black text-white animate-bounce">{timer}</div>
           </div>
        )}
      </div>
    </div>
  );
};

export default DuelLobby;
