export type ChimeType = 'bell' | 'marimba' | 'gong' | 'none';

export interface ChimeOption {
  id: ChimeType;
  label: string;
  description: string;
}

export const CHIME_OPTIONS: ChimeOption[] = [
  { id: 'bell', label: 'Café Bell', description: 'Warm metallic counter bell' },
  { id: 'marimba', label: 'Soft Marimba', description: 'Gentle ascending triad' },
  { id: 'gong', label: 'Zen Gong', description: 'Calm resonant harmonic tone' },
  { id: 'none', label: 'Silent', description: 'No sound on completion' },
];

const CHIME_STORAGE_KEY = 'pomodoro_chime_type';
export const CHIME_CHANGED_EVENT = 'chimeTypeChanged';

export const getSelectedChime = (): ChimeType => {
  try {
    const saved = localStorage.getItem(CHIME_STORAGE_KEY);
    if (saved && CHIME_OPTIONS.some((opt) => opt.id === saved)) {
      return saved as ChimeType;
    }
  } catch {}
  return 'bell';
};

export const setSelectedChime = (chime: ChimeType): void => {
  try {
    localStorage.setItem(CHIME_STORAGE_KEY, chime);
    window.dispatchEvent(new CustomEvent(CHIME_CHANGED_EVENT, { detail: { chime } }));
  } catch (error) {
    console.error('Error saving chime setting:', error);
  }
};

let sharedAudioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
};

const playTone = (
  ctx: AudioContext,
  frequency: number,
  startOffset: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine'
) => {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
};

export const playCompletionChime = (chime: ChimeType = getSelectedChime()): void => {
  if (chime === 'none') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (chime) {
    case 'bell':
      // Warm service-bell fundamental + bright harmonic overtone
      playTone(ctx, 880, 0, 0.9, 0.22, 'sine');
      playTone(ctx, 1760, 0, 0.55, 0.08, 'sine');
      playTone(ctx, 1318.5, 0.14, 0.85, 0.16, 'sine');
      break;
    case 'marimba':
      // Gentle ascending C major triad (C5 -> E5 -> G5)
      playTone(ctx, 523.25, 0, 0.35, 0.22, 'triangle');
      playTone(ctx, 659.25, 0.14, 0.38, 0.22, 'triangle');
      playTone(ctx, 783.99, 0.28, 0.65, 0.24, 'triangle');
      break;
    case 'gong':
      // Deep resonant chord with slow decay
      playTone(ctx, 220, 0, 1.8, 0.2, 'sine');
      playTone(ctx, 329.63, 0.02, 1.5, 0.12, 'sine');
      playTone(ctx, 440, 0.04, 1.3, 0.08, 'triangle');
      break;
  }
};
