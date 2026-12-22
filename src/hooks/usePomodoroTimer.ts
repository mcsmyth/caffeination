import { useState, useEffect, useCallback, useRef } from 'react';

interface UsePomodoroTimerReturn {
  timeRemaining: number; // in seconds
  isRunning: boolean;
  isComplete: boolean;
  sessionId: number; // Increments when a new timer session starts
  start: () => void;
  pause: () => void;
  reset: () => void;
  setTime: (seconds: number) => void;
  addTime: (extraSeconds: number) => void;
  completeNow: () => void;
}

export const usePomodoroTimer = (initialTime: number = 1500): UsePomodoroTimerReturn => {
  const [timeRemaining, setTimeRemaining] = useState<number>(initialTime);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isComplete, setIsComplete] = useState<boolean>(false);
  const [sessionId, setSessionId] = useState<number>(0);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wasCompleteRef = useRef<boolean>(false);
  const endTimeRef = useRef<number | null>(null);
  const remainingRef = useRef<number>(initialTime);
  const initialTimeRef = useRef<number>(initialTime);

  initialTimeRef.current = initialTime;

  const clearTimerInterval = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const syncRemainingFromClock = useCallback(() => {
    if (endTimeRef.current === null) return;
    const msLeft = endTimeRef.current - Date.now();
    const secsLeft = Math.max(0, Math.ceil(msLeft / 1000));

    remainingRef.current = secsLeft;
    setTimeRemaining(secsLeft);

    if (secsLeft <= 0) {
      clearTimerInterval();
      endTimeRef.current = null;
      setIsRunning(false);
      setIsComplete(true);
      wasCompleteRef.current = true;
    }
  }, [clearTimerInterval]);

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      clearTimerInterval();
    };
  }, [clearTimerInterval]);

  // Wall-clock timer countdown logic (resilient to background tab throttling)
  useEffect(() => {
    if (!isRunning) {
      clearTimerInterval();
      return;
    }

    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + remainingRef.current * 1000;
    }

    syncRemainingFromClock();
    intervalRef.current = setInterval(syncRemainingFromClock, 250);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncRemainingFromClock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimerInterval();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isRunning, clearTimerInterval, syncRemainingFromClock]);

  const start = useCallback(() => {
    const currentInitial = initialTimeRef.current;
    let nextRemaining = remainingRef.current;

    // If starting after completion or at zero, restart from full initial time
    if (wasCompleteRef.current || nextRemaining <= 0) {
      nextRemaining = currentInitial;
      remainingRef.current = nextRemaining;
      setTimeRemaining(nextRemaining);
      setSessionId((prev) => prev + 1);
    } else if (nextRemaining === currentInitial) {
      setSessionId((prev) => prev + 1);
    }

    endTimeRef.current = Date.now() + nextRemaining * 1000;
    wasCompleteRef.current = false;
    setIsRunning(true);
    setIsComplete(false);
  }, []);

  const pause = useCallback(() => {
    if (endTimeRef.current !== null) {
      const secsLeft = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      remainingRef.current = secsLeft;
      setTimeRemaining(secsLeft);
      endTimeRef.current = null;
    }
    setIsRunning(false);
  }, []);

  const reset = useCallback(() => {
    clearTimerInterval();
    endTimeRef.current = null;
    remainingRef.current = initialTimeRef.current;
    setIsRunning(false);
    setIsComplete(false);
    wasCompleteRef.current = false;
    setTimeRemaining(initialTimeRef.current);
  }, [clearTimerInterval]);

  const setTime = useCallback(
    (seconds: number) => {
      clearTimerInterval();
      endTimeRef.current = null;
      remainingRef.current = seconds;
      setIsRunning(false);
      setIsComplete(false);
      wasCompleteRef.current = false;
      setTimeRemaining(seconds);
    },
    [clearTimerInterval]
  );

  const addTime = useCallback((extraSeconds: number) => {
    if (extraSeconds <= 0) return;
    if (endTimeRef.current !== null) {
      endTimeRef.current += extraSeconds * 1000;
      const secsLeft = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      remainingRef.current = secsLeft;
      setTimeRemaining(secsLeft);
    } else {
      const next = remainingRef.current + extraSeconds;
      remainingRef.current = next;
      setTimeRemaining(next);
      setIsComplete(false);
      wasCompleteRef.current = false;
    }
  }, []);

  const completeNow = useCallback(() => {
    clearTimerInterval();
    endTimeRef.current = null;
    remainingRef.current = 0;
    setTimeRemaining(0);
    setIsRunning(false);
    setIsComplete(true);
    wasCompleteRef.current = true;
  }, [clearTimerInterval]);

  return {
    timeRemaining,
    isRunning,
    isComplete,
    sessionId,
    start,
    pause,
    reset,
    setTime,
    addTime,
    completeNow,
  };
};

