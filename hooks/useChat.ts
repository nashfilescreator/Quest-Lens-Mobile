import { useState, useCallback } from 'react';
import { ChatMessage } from '../types';

export const useChat = (chatId: string | null | undefined) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const sendMessage = useCallback(async (text: string, user: { id: string; name: string; avatar: string }) => {
     const newMsg: ChatMessage = {
       id: `local-msg-${Date.now()}`,
       text, 
       senderId: user.id, 
       senderName: user.name, 
       avatarSeed: user.avatar, 
       timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
     };
     setMessages(prev => [...prev, newMsg]);
     
     // Mock AI response if it's the neighborhood guide
     if (chatId === 'oracle' || text.toLowerCase().includes('guide')) {
         setTimeout(() => {
             const aiMsg: ChatMessage = {
                 id: `ai-msg-${Date.now()}`,
                 text: "I'm here to help with your discovery! (Mock mode enabled)",
                 senderId: 'ai',
                 senderName: 'Guide',
                 avatarSeed: 'Felix',
                 timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
             };
             setMessages(prev => [...prev, aiMsg]);
         }, 1000);
     }
  }, [chatId]);

  return { messages, sendMessage };
};
