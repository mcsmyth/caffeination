import { getFeatureAccess } from './featureAccess';

describe('featureAccess (Free Guest Mode vs Signed-In Account)', () => {
  it('locks analytics, streaks, daily goals, cloud sync, custom time, and todo list for logged-out guests', () => {
    expect(getFeatureAccess(false)).toEqual({
      analytics: false,
      streaks: false,
      dailyGoals: false,
      cloudSync: false,
      customTime: false,
      todoList: false,
    });
  });

  it('unlocks all features for signed-in users', () => {
    expect(getFeatureAccess(true)).toEqual({
      analytics: true,
      streaks: true,
      dailyGoals: true,
      cloudSync: true,
      customTime: true,
      todoList: true,
    });
  });
});
