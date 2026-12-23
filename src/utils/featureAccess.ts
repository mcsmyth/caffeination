/**
 * Centralized capability flags separating Free Guest Mode from Signed-In accounts.
 * Logged-out users get the core timer presets, café scenes, music, ambience, and chimes.
 * Signed-in users unlock Custom Time, Todo List & task tracking, Focus Analytics,
 * streaks, daily focus goals, and private cloud sync.
 */
export interface FeatureAccess {
  analytics: boolean;
  streaks: boolean;
  dailyGoals: boolean;
  cloudSync: boolean;
  customTime: boolean;
  todoList: boolean;
}

export const getFeatureAccess = (isSignedIn: boolean): FeatureAccess => ({
  analytics: isSignedIn,
  streaks: isSignedIn,
  dailyGoals: isSignedIn,
  cloudSync: isSignedIn,
  customTime: isSignedIn,
  todoList: isSignedIn,
});
