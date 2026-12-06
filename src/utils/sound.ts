import type { BuildInteractionKind } from '../types/furniture';

interface AudioOutput {
  ctx: AudioContext;
  output: GainNode;
}

interface VoiceEnvelope {
  duration: number;
  level: number;
  attack?: number;
}

interface ToneVoice extends VoiceEnvelope {
  frequency: number;
  endFrequency?: number;
  wave?: OscillatorType;
}

interface NoiseVoice extends VoiceEnvelope {
  frequency: number;
  q: number;
}

function clampProgress(progress: number) {
  return Math.max(0, Math.min(1, progress));
}

function vibrate(pattern: VibratePattern) {
  try {
    if (typeof navigator !== 'undefined') navigator.vibrate?.(pattern);
  } catch {
    // Some browsers disable haptics when the page loses focus.
  }
}

class TactileSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private soundEnabled = true;
  private readonly playingVoices = new Set<AudioScheduledSourceNode>();

  get enabled() {
    return this.soundEnabled;
  }

  set enabled(next: boolean) {
    this.setEnabled(next);
  }

  setEnabled(next: boolean) {
    if (this.soundEnabled === next) return;
    this.soundEnabled = next;
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;

    const now = this.ctx.currentTime;
    const gain = this.masterGain.gain;
    gain.cancelScheduledValues(now);
    if (next) {
      // Discard queued notes and tails from before the mute.
      for (const voice of this.playingVoices) voice.stop(now);
      gain.setValueAtTime(1, now);
    } else {
      gain.setTargetAtTime(0, now, 0.01);
      gain.setValueAtTime(0, now + 0.08);
    }
  }

  private ensureOutput(): AudioOutput | null {
    if (!this.soundEnabled || typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx = window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = null;
      this.playingVoices.clear();
    }
    if (!this.masterGain) return null;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return { ctx: this.ctx, output: this.masterGain };
  }

  private stopVoiceAt(voice: AudioScheduledSourceNode, time: number) {
    this.playingVoices.add(voice);
    voice.addEventListener('ended', () => this.playingVoices.delete(voice), { once: true });
    voice.stop(time);
  }

  private createNoiseBuffer(ctx: AudioContext) {
    if (this.noiseBuffer) return this.noiseBuffer;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.24), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    return buffer;
  }

  private envelope({ ctx, output }: AudioOutput, time: number, { duration, level, attack = 0.002 }: VoiceEnvelope) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(level, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    gain.connect(output);
    return gain;
  }

  private tone(audio: AudioOutput, time: number, voice: ToneVoice) {
    const osc = audio.ctx.createOscillator();
    osc.type = voice.wave ?? 'sine';
    osc.frequency.setValueAtTime(voice.frequency, time);
    if (voice.endFrequency !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(voice.endFrequency, time + voice.duration * 0.85);
    }
    osc.connect(this.envelope(audio, time, voice));
    osc.start(time);
    this.stopVoiceAt(osc, time + voice.duration + 0.004);
  }

  private filteredNoise(audio: AudioOutput, time: number, voice: NoiseVoice) {
    const source = audio.ctx.createBufferSource();
    const filter = audio.ctx.createBiquadFilter();
    const buffer = this.createNoiseBuffer(audio.ctx);
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = voice.frequency;
    filter.Q.value = voice.q;
    source.connect(filter).connect(this.envelope(audio, time, voice));
    const duration = voice.duration + 0.004;
    source.start(time, Math.random() * Math.max(0, buffer.duration - duration));
    this.stopVoiceAt(source, time + duration);
  }

  /** Crisp, soft tactile keycap click for game buttons & tabs */
  playUiPress() {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.028);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.068, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);

    osc.connect(gain).connect(output);
    osc.start(now);
    this.stopVoiceAt(osc, now + 0.036);
  }

  /** Cozy wooden pedestal drop thud + pop when spawning a furniture piece onto the turntable */
  playItemDrop() {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    // Warm hollow wood body landing
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(165, now);
    body.frequency.exponentialRampToValueAtTime(74, now + 0.095);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.16, now + 0.008);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.115);

    // Subtle cheerful marimba pop right after landing
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(440, now + 0.032);
    pop.frequency.exponentialRampToValueAtTime(587.33, now + 0.095);

    popGain.gain.setValueAtTime(0.0008, now + 0.03);
    popGain.gain.linearRampToValueAtTime(0.06, now + 0.044);
    popGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);

    body.connect(bodyGain).connect(output);
    pop.connect(popGain).connect(output);

    body.start(now);
    this.stopVoiceAt(body, now + 0.125);
    pop.start(now + 0.03);
    this.stopVoiceAt(pop, now + 0.15);
  }

  /** Playful 3-note bubble arpeggio for Mystery Box / Random pick */
  playMysteryPop() {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    const notes = [392.0, 523.25, 659.25]; // G4 - C5 - E5
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t + 0.09);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);

      osc.connect(gain).connect(output);
      osc.start(t);
      this.stopVoiceAt(osc, t + 0.16);
    });
  }

  /** Gentle mechanical notch click when dragging the Explode fader */
  playSliderTick(ratio: number) {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 360 + Math.min(1, Math.max(0, ratio)) * 320;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.018);

    gain.gain.setValueAtTime(0.036, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);

    osc.connect(gain).connect(output);
    osc.start(now);
    this.stopVoiceAt(osc, now + 0.025);
  }

  /** Playful springy wood wobble sound */
  playWobbleCreak() {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(245, now + 0.17);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.25);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.27);

    osc.connect(gain).connect(output);
    osc.start(now);
    this.stopVoiceAt(osc, now + 0.28);
  }

  private playWoodJoint(audio: AudioOutput, time: number) {
    // Hollow board resonance sits below the short edge-on-wood contact.
    this.tone(audio, time, { wave: 'triangle', frequency: 176, endFrequency: 87, duration: 0.18, level: 0.21, attack: 0.005 });
    this.filteredNoise(audio, time, { frequency: 650, q: 0.9, duration: 0.042, level: 0.21 });
    this.tone(audio, time + 0.034, { frequency: 335, endFrequency: 279, duration: 0.12, level: 0.042 });
  }

  playWoodSnap() {
    const audio = this.ensureOutput();
    if (audio) this.playWoodJoint(audio, audio.ctx.currentTime);
  }

  playStepComplete(kind: BuildInteractionKind) {
    if (kind === 'cam-lock') vibrate([10, 20, 14]);
    else if (kind === 'click-latch' || kind === 'tap-hammer') vibrate(14);

    const audio = this.ensureOutput();
    if (!audio) return;
    const time = audio.ctx.currentTime;

    switch (kind) {
      case 'tap-hammer':
        this.tone(audio, time, { wave: 'triangle', frequency: 151, endFrequency: 70, duration: 0.12, level: 0.23 });
        this.filteredNoise(audio, time, { frequency: 845, q: 1.05, duration: 0.026, level: 0.24 });
        this.tone(audio, time + 0.046, { frequency: 582, duration: 0.075, level: 0.035 });
        this.tone(audio, time + 0.095, { frequency: 777, duration: 0.088, level: 0.025 });
        break;
      case 'screw':
        this.filteredNoise(audio, time, { frequency: 2350, q: 4.4, duration: 0.023, level: 0.27 });
        this.filteredNoise(audio, time + 0.034, { frequency: 3140, q: 5.1, duration: 0.024, level: 0.32 });
        this.tone(audio, time + 0.05, { frequency: 1720, endFrequency: 1620, duration: 0.102, level: 0.075 });
        this.tone(audio, time + 0.05, { frequency: 3120, duration: 0.056, level: 0.035 });
        break;
      case 'cam-lock':
        this.filteredNoise(audio, time, { frequency: 1180, q: 2.1, duration: 0.032, level: 0.29 });
        this.tone(audio, time, { wave: 'triangle', frequency: 487, endFrequency: 257, duration: 0.043, level: 0.11 });
        this.filteredNoise(audio, time + 0.04, { frequency: 1980, q: 2.9, duration: 0.037, level: 0.32 });
        this.tone(audio, time + 0.052, { wave: 'triangle', frequency: 139, endFrequency: 62, duration: 0.16, level: 0.23 });
        break;
      case 'click-latch':
        this.filteredNoise(audio, time, { frequency: 3710, q: 1.8, duration: 0.019, level: 0.25, attack: 0.001 });
        this.tone(audio, time, { frequency: 2130, endFrequency: 1170, duration: 0.022, level: 0.095 });
        this.filteredNoise(audio, time + 0.025, { frequency: 4830, q: 3.0, duration: 0.026, level: 0.26 });
        this.tone(audio, time + 0.027, { frequency: 2670, endFrequency: 1890, duration: 0.029, level: 0.064 });
        break;
      case 'slide-track':
        this.filteredNoise(audio, time, { frequency: 780, q: 0.8, duration: 0.092, level: 0.14, attack: 0.022 });
        this.tone(audio, time + 0.069, { wave: 'triangle', frequency: 128, endFrequency: 58, duration: 0.13, level: 0.22 });
        this.filteredNoise(audio, time + 0.069, { frequency: 510, q: 0.95, duration: 0.047, level: 0.18 });
        this.filteredNoise(audio, time + 0.106, { frequency: 2620, q: 3.4, duration: 0.023, level: 0.17 });
        break;
      case 'snap':
        this.playWoodJoint(audio, time);
        break;
    }
  }

  /** Crisp light click when rotating a part or clicking UI */
  playRotateTick() {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(355, now + 0.034);

    gain.gain.setValueAtTime(0.068, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.04);

    osc.connect(gain).connect(output);
    osc.start(now);
    this.stopVoiceAt(osc, now + 0.045);
  }

  playSingleRatchetClick(progress: number) {
    vibrate(8);
    const audio = this.ensureOutput();
    if (!audio) return;
    const time = audio.ctx.currentTime;
    const tension = clampProgress(progress);
    this.filteredNoise(audio, time, { frequency: 1920 + tension * 760, q: 3.4, duration: 0.018, level: 0.13 });
    this.tone(audio, time, { wave: 'triangle', frequency: 830 + tension * 345, endFrequency: 485, duration: 0.024, level: 0.035 });
  }

  /** Soft muted thud when trying to place a misaligned part */
  playMisalignedBump() {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(105, now + 0.12);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain).connect(output);
    osc.start(now);
    this.stopVoiceAt(osc, now + 0.14);
  }

  playMalletTap(step: number, total = 3) {
    if (step >= total) return;
    vibrate(14);
    const audio = this.ensureOutput();
    if (!audio) return;
    const time = audio.ctx.currentTime;
    const depth = clampProgress(step / Math.max(1, total));
    this.tone(audio, time, { wave: 'triangle', frequency: 175 + depth * 73, endFrequency: 100 + depth * 25, duration: 0.072, level: 0.15 });
    this.filteredNoise(audio, time, { frequency: 930 + depth * 410, q: 1.25, duration: 0.021, level: 0.16 });
  }

  playSlideTick(progress: number) {
    const audio = this.ensureOutput();
    if (!audio) return;
    const position = clampProgress(progress);
    this.filteredNoise(audio, audio.ctx.currentTime, {
      frequency: 710 + position * 310, q: 0.82, duration: 0.042, level: 0.084, attack: 0.008,
    });
  }

  playCamLockTurn(progress: number) {
    const audio = this.ensureOutput();
    if (!audio) return;
    const time = audio.ctx.currentTime;
    const tension = clampProgress(progress);
    this.filteredNoise(audio, time, { frequency: 1040 + tension * 380, q: 1.95, duration: 0.026, level: 0.128 });
    this.tone(audio, time, { wave: 'triangle', frequency: 412 + tension * 250, endFrequency: 312, duration: 0.031, level: 0.043 });
  }

  /** Warm cozy marimba victory chord upon finishing assembly */
  playCompleteChime() {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, output } = audio;
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    notes.forEach((freq, i) => {
      const t = now + i * 0.082;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(i === 3 ? 0.095 : 0.075, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.62);

      osc.connect(gain).connect(output);
      osc.start(t);
      this.stopVoiceAt(osc, t + 0.65);
    });
  }
}

export const soundEngine = new TactileSoundEngine();
