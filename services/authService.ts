import { INITIAL_STATS } from '../constants';
import { UserStats } from '../types';

/**
 * Local Storage-based Authentication System.
 * Replaces Firebase to ensure offline functionality and zero external dependencies.
 */

const STORAGE_KEY = 'questlens_user_profile';

export const registerUser = async (email: string, pass: string, username: string) => {
  const newUser = {
    uid: `local-${Date.now()}`,
    email,
    displayName: username
  };
  
  const initialData: UserStats = {
    ...INITIAL_STATS,
    username: username,
    avatarSeed: username || 'Felix',
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
  localStorage.setItem('questlens_authenticated', 'true');
  return newUser;
};

export const loginUser = async (email: string, pass: string) => {
  // Simple check for existence of a local profile
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) throw new Error("No profile found. Please register.");
  
  const profile = JSON.parse(saved);
  localStorage.setItem('questlens_authenticated', 'true');
  return {
    uid: profile.uid || 'local-user',
    email,
    displayName: profile.username
  };
};

export const logoutUser = async () => {
  localStorage.removeItem('questlens_authenticated');
};

export const resetPassword = async (email: string) => {
  // Mock reset
  console.log(`Password reset link "sent" to ${email}`);
};

export const ensureUserProfile = async (user: any) => {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    const initialData = {
      ...INITIAL_STATS,
      username: user.displayName || 'Explorer',
      uid: user.uid,
      email: user.email,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
  }
};
