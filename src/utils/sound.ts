/**
 * Unified Cozy Low-Poly Wooden & Mechanical Foley Synthesizer.
 * Warm, organic, non-fatiguing game audio using Web Audio API.
 */

class TactileSoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Crisp, soft tactile keycap click for game buttons & tabs */
  playUiPress() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.028);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.068, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  /** Cozy wooden pedestal drop thud + pop when spawning a furniture piece onto the turntable */
  playItemDrop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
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

    body.connect(bodyGain).connect(ctx.destination);
    pop.connect(popGain).connect(ctx.destination);

    body.start(now);
    body.stop(now + 0.125);
    pop.start(now + 0.03);
    pop.stop(now + 0.15);
  }

  /** Playful 3-note bubble arpeggio for Mystery Box / Random pick */
  playMysteryPop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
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

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  /** Gentle mechanical notch click when dragging the Explode fader */
  playSliderTick(ratio: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 360 + Math.min(1, Math.max(0, ratio)) * 320;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.018);

    gain.gain.setValueAtTime(0.036, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  /** Playful springy wood wobble sound */
  playWobbleCreak() {
    const ctx = this.ensureContext();
    if (!ctx) return;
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

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  /** Soft wooden knock when a birch board seats into position */
  playWoodSnap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(198, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.088);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.19, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.115);

    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = 'sine';
    click.frequency.setValueAtTime(710, now);
    click.frequency.exponentialRampToValueAtTime(260, now + 0.026);
    clickGain.gain.setValueAtTime(0.075, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    osc.connect(gain).connect(ctx.destination);
    click.connect(clickGain).connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.12);
    click.start(now);
    click.stop(now + 0.036);
  }

  /** Crisp light click when rotating a part or clicking UI */
  playRotateTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(355, now + 0.034);

    gain.gain.setValueAtTime(0.068, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.04);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /** Gentle metallic ratchet clicks for Allen key / hex screws */
  playRatchetTighten() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const clicks = [0, 0.065, 0.13, 0.195];
    clicks.forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 920 + idx * 95;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, t + 0.024);

      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.035);
    });
  }

  /** Single tactile ratchet tick whose pitch subtly rises as the screw gets tighter */
  playSingleRatchetClick(progress: number) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(8);
      } catch {
        // ignore unsupported browsers
      }
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 840 + Math.min(1, Math.max(0, progress)) * 420;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, now + 0.022);

    gain.gain.setValueAtTime(0.052, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /** Soft muted thud when trying to place a misaligned part */
  playMisalignedBump() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(105, now + 0.12);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Wooden mallet tap on dowels/pegs — pitch tightens as dowel sinks home */
  playMalletTap(step: number, total = 3) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(14);
      } catch {
        // ignore
      }
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const ratio = Math.min(1, step / Math.max(1, total));

    // Hollow mallet thud
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    const startFreq = 185 + ratio * 75;
    body.frequency.setValueAtTime(startFreq, now);
    body.frequency.exponentialRampToValueAtTime(76 + ratio * 28, now + 0.085);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.22, now + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);

    // Crisp hardwood impact transient
    const crack = ctx.createOscillator();
    const crackGain = ctx.createGain();
    crack.type = 'sine';
    crack.frequency.setValueAtTime(780 + ratio * 240, now);
    crack.frequency.exponentialRampToValueAtTime(300, now + 0.022);
    crackGain.gain.setValueAtTime(0.09, now);
    crackGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);

    body.connect(bodyGain).connect(ctx.destination);
    crack.connect(crackGain).connect(ctx.destination);
    body.start(now);
    body.stop(now + 0.12);
    crack.start(now);
    crack.stop(now + 0.032);
  }

  /** Soft wooden/metal groove friction tick while sliding a drawer or back panel */
  playSlideTick(ratio: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const f = 260 + Math.min(1, Math.max(0, ratio)) * 220;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.8, now + 0.026);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.03);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.034);
  }

  /** Metallic cam-lock 180-degree twist tension tick */
  playCamLockTurn(ratio: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const f = 540 + Math.min(1, Math.max(0, ratio)) * 360;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.78, now + 0.025);

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.03);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  /** Crisp IKEA cam-lock 180° KA-CHICK snap! */
  playCamLockSnap() {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([10, 20, 14]);
      } catch {
        // ignore
      }
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    [0, 0.045].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 1120 : 1540, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 520 : 880, t + 0.04);

      gain.gain.setValueAtTime(idx === 0 ? 0.08 : 0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    });
  }

  /** Snappy plastic/metal clip-on click for casters, feet, trays, hinges, cushions */
  playClickLatch() {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // ignore
      }
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.022);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1480, now + 0.022);
    osc2.frequency.exponentialRampToValueAtTime(760, now + 0.052);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
    gain2.gain.setValueAtTime(0.085, now + 0.022);
    gain2.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);

    osc.connect(gain).connect(ctx.destination);
    osc2.connect(gain2).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
    osc2.start(now + 0.022);
    osc2.stop(now + 0.065);
  }

  /** Warm cozy marimba victory chord upon finishing assembly */
  playCompleteChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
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

      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  }
}

export const soundEngine = new TactileSoundEngine();
