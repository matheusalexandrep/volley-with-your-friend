import type { SimEvent, TeamId, TimingGrade, TouchType } from '../game/types';

/**
 * Pure Web Audio API sound synthesizer for beach volleyball impacts,
 * timing feedback chimes, spike slow-mo low-pass filter, charge riser,
 * referee whistles, and crowd cheers.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private lowPass: BiquadFilterNode | null = null;
  private volume = 0.7;

  // Continuous spike charge riser nodes
  private riserOsc: OscillatorNode | null = null;
  private riserGain: GainNode | null = null;
  private slowMoActive = false;

  private ensureContext(): AudioContext | null {
    if (this.volume <= 0.001) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.lowPass = this.ctx.createBiquadFilter();
      this.lowPass.type = 'lowpass';
      this.lowPass.frequency.value = 20000;
      this.lowPass.Q.value = 0.8;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.lowPass.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOutputNode(): AudioNode | null {
    this.ensureContext();
    return this.lowPass ?? this.masterGain;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  /** Smoothly muffles game audio with a low-pass filter during slow-mo spike */
  public setSlowMoAudio(active: boolean): void {
    if (this.slowMoActive === active) return;
    this.slowMoActive = active;
    if (!this.ctx || !this.lowPass) return;
    const t = this.ctx.currentTime;
    this.lowPass.frequency.cancelScheduledValues(t);
    this.lowPass.frequency.setTargetAtTime(active ? 520 : 20000, t, active ? 0.04 : 0.03);
  }

  /** Rising synth cue tracking the spike power bar (bypasses low-pass so it stays crisp) */
  public updateSpikeChargeRiser(active: boolean, power: number, inGoldZone: boolean): void {
    if (!active || this.volume <= 0.001) {
      this.stopRiser();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.riserOsc || !this.riserGain) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 210;
      gain.gain.value = 0.001;
      osc.connect(gain).connect(this.masterGain);
      osc.start();
      this.riserOsc = osc;
      this.riserGain = gain;
    }

    const t = ctx.currentTime;
    const clampedP = Math.max(0, Math.min(1, power));
    const freq = 200 + clampedP * 520 + (inGoldZone ? 110 : 0);
    const amp = 0.055 + clampedP * 0.075 + (inGoldZone ? 0.035 : 0);
    this.riserOsc.frequency.setTargetAtTime(freq, t, 0.02);
    this.riserGain.gain.setTargetAtTime(amp, t, 0.025);
  }

  private stopRiser(): void {
    if (this.riserGain && this.ctx) {
      try {
        this.riserGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.015);
      } catch {
        // ignore
      }
    }
    if (this.riserOsc) {
      const osc = this.riserOsc;
      this.riserOsc = null;
      this.riserGain = null;
      setTimeout(() => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      }, 45);
    }
  }

  public handleEvents(events: SimEvent[], localTeam: TeamId = 'A'): void {
    for (const ev of events) {
      if (ev.type === 'touch' && ev.touch) {
        this.playBallHit(
          ev.touch.touchType,
          ev.touch.grade,
          ev.touch.power ?? ev.intensity ?? 0.5,
          Boolean(ev.touch.goldBonus)
        );
      } else if (ev.type === 'spike_timing' && ev.grade) {
        this.playSpikeTimingLock(ev.grade);
      } else if (ev.type === 'spike_miss') {
        this.playSpikeMiss();
      } else if (ev.type === 'whistle') {
        this.playWhistle(false);
      } else if (ev.type === 'point' && ev.point) {
        this.playPointScore(
          ev.point.winner === localTeam,
          ev.point.reason === 'ace' || ev.point.reason === 'block_point'
        );
      } else if (ev.type === 'dive') {
        this.playSandWhoosh();
      } else if (ev.type === 'net_hit') {
        this.playNetThud();
      } else if (ev.type === 'ground_bounce') {
        this.playGroundBounce(ev.intensity ?? 0.5);
      } else if (ev.type === 'set_over' || ev.type === 'match_over') {
        this.playWhistle(true);
      }
    }
  }

  /** Subtle low-latency click cue when initiating a local swing online before server confirms */
  public playOptimisticSwing(): void {
    this.playTone(340, 260, 0.04, 0.045, 'sine');
  }

  public playUiClick(): void {
    const ctx = this.ensureContext();
    const out = this.getOutputNode();
    if (!ctx || !out) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.045);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  private playSpikeTimingLock(grade: TimingGrade): void {
    // Crisp chime + deep slow-mo drop pulse (bypasses low-pass)
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    const drop = ctx.createOscillator();
    const dg = ctx.createGain();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(175, t);
    drop.frequency.exponentialRampToValueAtTime(52, t + 0.22);
    dg.gain.setValueAtTime(0.28, t);
    dg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    drop.connect(dg).connect(this.masterGain);
    drop.start(t);
    drop.stop(t + 0.25);

    if (grade === 'perfect') {
      this.playDirectTone(987.77, 1318.5, 0.14, 0.14, 'sine');
    } else {
      this.playDirectTone(659.25, 783.99, 0.12, 0.1, 'sine');
    }
  }

  private playSpikeMiss(): void {
    // Air whiff sound
    this.playNoiseBurst(0.14, 520, 0.14, true);
    this.playTone(210, 120, 0.12, 0.08, 'sine');
  }

  private playBallHit(
    type: TouchType,
    grade: TimingGrade,
    power = 0.5,
    goldBonus = false
  ): void {
    const ctx = this.ensureContext();
    const out = this.getOutputNode();
    if (!ctx || !out) return;
    const t = ctx.currentTime;

    const isSpike = type === 'spike' || type === 'serve_jump';
    const isHeavy = isSpike || type === 'block';
    const powerScale = isSpike ? 0.55 + Math.max(0, Math.min(1, power)) * 0.95 : 1.0;

    // 1. Hollow volleyball skin thump + sub-bass punch on strong spikes
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const baseFreq = isSpike
      ? 195 + power * 75
      : isHeavy
        ? 210
        : type === 'set' || type === 'tip'
          ? 310
          : 250;
    const endFreq = isSpike ? 44 : isHeavy ? 62 : 105;

    osc.type = isHeavy ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + (isHeavy ? 0.16 : 0.09));

    const amp = Math.min(0.68, (isHeavy ? 0.42 : type === 'set' ? 0.2 : 0.3) * powerScale);
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.18 : 0.1));
    osc.connect(g).connect(isSpike && this.masterGain ? this.masterGain : out);
    osc.start(t);
    osc.stop(t + 0.19);

    // 2. Palm slap crack (much louder & sharper with spike power!)
    if (isHeavy || type === 'bump' || type === 'serve_underhand') {
      this.playNoiseBurst(
        isHeavy ? 0.08 : 0.035,
        isSpike ? 1600 + power * 1200 : isHeavy ? 1800 : 1100,
        Math.min(0.5, (isHeavy ? 0.28 : 0.12) * powerScale)
      );
    }

    // 3. Timing / Gold-Zone harmonic feedback
    if (goldBonus) {
      this.playDirectTone(880, 1318.5, 0.16, 0.15, 'sine', 0);
      this.playDirectTone(1174.66, 1760, 0.18, 0.13, 'triangle', 0.04);
    } else if (grade === 'perfect') {
      this.playTone(880, 1174.66, 0.11, 0.12, 'sine');
    } else if (grade === 'good') {
      this.playTone(587.33, 659.25, 0.08, 0.06, 'sine');
    } else {
      this.playTone(220, 155, 0.13, 0.1, 'sawtooth');
    }
  }

  private playWhistle(longDouble: boolean): void {
    const ctx = this.ensureContext();
    const out = this.getOutputNode();
    if (!ctx || !out) return;
    const t = ctx.currentTime;

    const triggerBlast = (start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const g = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2850, start);

      lfo.frequency.value = 34;
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain).connect(osc.frequency);

      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.02);
      g.gain.setValueAtTime(0.13, start + dur - 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(g).connect(out);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + dur + 0.01);
      lfo.stop(start + dur + 0.01);
    };

    if (longDouble) {
      triggerBlast(t, 0.18);
      triggerBlast(t + 0.24, 0.42);
    } else {
      triggerBlast(t, 0.2);
    }
  }

  private playPointScore(humanWon: boolean, exciting: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.playNoiseBurst(exciting ? 0.75 : 0.45, exciting ? 950 : 750, exciting ? 0.14 : 0.08, true);

    if (humanWon) {
      this.playTone(523.25, 523.25, 0.12, 0.11, 'triangle', 0);
      this.playTone(659.25, 659.25, 0.12, 0.11, 'triangle', 0.09);
      this.playTone(783.99, 1046.5, 0.24, 0.13, 'triangle', 0.18);
    } else {
      this.playTone(392.0, 349.23, 0.14, 0.09, 'triangle', 0);
      this.playTone(311.13, 261.63, 0.24, 0.09, 'triangle', 0.13);
    }
  }

  private playSandWhoosh(): void {
    this.playNoiseBurst(0.22, 650, 0.15, true);
  }

  private playNetThud(): void {
    this.playTone(140, 75, 0.1, 0.15, 'triangle');
  }

  private playGroundBounce(intensity: number): void {
    this.playTone(135, 60, 0.09, 0.18 * intensity, 'sine');
    this.playNoiseBurst(0.05, 500, 0.09 * intensity);
  }

  private playDirectTone(
    fStart: number,
    fEnd: number,
    dur: number,
    gainVal: number,
    type: OscillatorType,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + dur);
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  private playTone(
    fStart: number,
    fEnd: number,
    dur: number,
    gainVal: number,
    type: OscillatorType,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    const out = this.getOutputNode();
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + dur);
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  private playNoiseBurst(dur: number, filterFreq: number, gainVal: number, swell = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutputNode();
    if (!ctx || !out) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = swell ? 0.9 : 1.5;

    const g = ctx.createGain();
    const t = ctx.currentTime;
    if (swell) {
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(gainVal, t + dur * 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    } else {
      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    }

    src.connect(filter).connect(g).connect(out);
    src.start(t);
  }
}
