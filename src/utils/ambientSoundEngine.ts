export type AmbientTrackId = 'rain' | 'cafe' | 'vinyl' | 'fireplace';

export interface AmbientTrackConfig {
  id: AmbientTrackId;
  label: string;
  description: string;
}

export const AMBIENT_TRACKS: AmbientTrackConfig[] = [
  { id: 'rain', label: 'Rain on Window', description: 'Soft steady rainfall' },
  { id: 'cafe', label: 'Café Hum', description: 'Warm distant coffee shop ambience' },
  { id: 'vinyl', label: 'Vinyl Crackle', description: 'Cozy lofi record warmth' },
  { id: 'fireplace', label: 'Fireplace', description: 'Gentle hearth rumble & embers' },
];

export type AmbientVolumes = Record<AmbientTrackId, number>; // 0.0 to 1.0

export const DEFAULT_AMBIENT_VOLUMES: AmbientVolumes = {
  rain: 0,
  cafe: 0,
  vinyl: 0,
  fireplace: 0,
};

const AMBIENT_VOLUMES_KEY = 'pomodoro_ambient_volumes';
export const AMBIENT_CHANGED_EVENT = 'ambientVolumesChanged';

export const getAmbientVolumes = (): AmbientVolumes => {
  try {
    const raw = localStorage.getItem(AMBIENT_VOLUMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        rain: clampVolume(parsed?.rain),
        cafe: clampVolume(parsed?.cafe),
        vinyl: clampVolume(parsed?.vinyl),
        fireplace: clampVolume(parsed?.fireplace),
      };
    }
  } catch {}
  return { ...DEFAULT_AMBIENT_VOLUMES };
};

export const setAmbientVolume = (trackId: AmbientTrackId, volume: number): AmbientVolumes => {
  const next = {
    ...getAmbientVolumes(),
    [trackId]: clampVolume(volume),
  };
  try {
    localStorage.setItem(AMBIENT_VOLUMES_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(AMBIENT_CHANGED_EVENT, { detail: next }));
  } catch (error) {
    console.error('Error saving ambient volumes:', error);
  }
  return next;
};

export const hasActiveAmbientTracks = (volumes: AmbientVolumes): boolean =>
  Object.values(volumes).some((v) => v > 0.001);

const clampVolume = (val: unknown): number => {
  if (typeof val !== 'number' || isNaN(val)) return 0;
  return Math.max(0, Math.min(1, val));
};

interface RunningChannel {
  source: AudioBufferSourceNode;
  lfo?: OscillatorNode;
  gain: GainNode;
  nodes: AudioNode[];
}

/**
 * Procedural Web Audio API soundscape engine for offline café ambience.
 * Generates smooth pink/brown noise and gentle crackle buffers once and
 * loops them with smooth gain ramps.
 */
class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private channels = new Map<AmbientTrackId, RunningChannel>();
  private buffers = new Map<AmbientTrackId, AudioBuffer>();
  private playing = false;
  private volumes: AmbientVolumes = { ...DEFAULT_AMBIENT_VOLUMES };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, id: AmbientTrackId): AudioBuffer {
    const existing = this.buffers.get(id);
    if (existing && existing.sampleRate === ctx.sampleRate) {
      return existing;
    }

    const durationSec = 4;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (id === 'rain') {
        // Pink-ish noise for natural rainfall
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
          b6 = white * 0.115926;
        }
      } else if (id === 'cafe') {
        // Soft Brownian/pink blend for warm room murmur
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.04 * white) / 1.04;
          data[i] = last * 1.8;
        }
      } else if (id === 'vinyl') {
        // Subtle floor hiss + sparse soft vinyl crackle pops
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          last = last * 0.92 + white * 0.08;
          let sample = last * 0.12;
          if (Math.random() < 0.00055) {
            sample += (Math.random() * 2 - 1) * 0.45;
          }
          data[i] = sample;
        }
      } else {
        // Fireplace: deep warm rumble + occasional soft ember crackle
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          let sample = last * 2.5;
          if (Math.random() < 0.00035) {
            sample += (Math.random() * 2 - 1) * 0.35;
          }
          data[i] = sample;
        }
      }
    }

    this.buffers.set(id, buffer);
    return buffer;
  }

  private startChannel(id: AmbientTrackId, targetVolume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const existing = this.channels.get(id);
    if (existing) {
      this.rampGain(ctx, existing.gain, targetVolume * this.getScale(id));
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx, id);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const nodes: AudioNode[] = [source, filter, gain];
    let lfo: OscillatorNode | undefined;

    if (id === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.6;
    } else if (id === 'cafe') {
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.85;
      // Gentle slow swell to feel alive
      const lfoGain = ctx.createGain();
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.18;
      lfoGain.gain.value = 70;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      nodes.push(lfo, lfoGain);
    } else if (id === 'vinyl') {
      filter.type = 'highpass';
      filter.frequency.value = 600;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const lfoGain = ctx.createGain();
      lfo = ctx.createOscillator();
      lfo.frequency.value = 0.35;
      lfoGain.gain.value = 55;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      nodes.push(lfo, lfoGain);
    }

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.rampGain(ctx, gain, targetVolume * this.getScale(id));
    this.channels.set(id, { source, lfo, gain, nodes });
  }

  private stopChannel(id: AmbientTrackId): void {
    const channel = this.channels.get(id);
    if (!channel) return;
    this.channels.delete(id);

    const ctx = this.ctx;
    if (ctx && ctx.state !== 'closed') {
      this.rampGain(ctx, channel.gain, 0.0001, 0.2);
      setTimeout(() => {
        try {
          channel.source.stop();
          channel.lfo?.stop();
        } catch {}
        channel.nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch {}
        });
      }, 240);
    } else {
      try {
        channel.source.stop();
        channel.lfo?.stop();
      } catch {}
    }
  }

  private getScale(id: AmbientTrackId): number {
    switch (id) {
      case 'rain':
        return 0.45;
      case 'cafe':
        return 0.35;
      case 'vinyl':
        return 0.4;
      case 'fireplace':
        return 0.5;
    }
  }

  private rampGain(ctx: AudioContext, gain: GainNode, value: number, durationSec = 0.25): void {
    const safe = Math.max(0.0001, value);
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), ctx.currentTime);
    gain.gain.linearRampToValueAtTime(safe, ctx.currentTime + durationSec);
  }

  public sync(shouldPlay: boolean, volumes: AmbientVolumes): void {
    this.playing = shouldPlay;
    this.volumes = volumes;

    (Object.keys(volumes) as AmbientTrackId[]).forEach((id) => {
      const vol = volumes[id];
      if (this.playing && vol > 0.001) {
        this.startChannel(id, vol);
      } else {
        this.stopChannel(id);
      }
    });
  }

  public stopAll(): void {
    this.playing = false;
    Array.from(this.channels.keys()).forEach((id) => this.stopChannel(id));
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();
