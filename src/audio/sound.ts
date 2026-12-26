import type { Cue } from './cues';

/** All sounds are synthesised here; there are no recordings. */
export class Sound {
  enabled = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private crowd!: GainNode;
  private noise!: AudioBuffer;

  /** Browsers only start audio after a click or key press. */
  unlock() {
    if (this.ctx) return void this.ctx.resume();
    try {
      this.ctx = new AudioContext();
    } catch {
      return; // no audio on this device: play silently
    }
    const ctx = this.ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.5;
    this.out.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // A low murmur that swells with what happens on the ice.
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 500;
    filter.Q.value = 0.6;
    this.crowd = ctx.createGain();
    this.crowd.gain.value = 0;
    source.connect(filter).connect(this.crowd).connect(this.out);
    source.start();
  }

  /** The murmur is only there while a match is on screen. */
  setCrowd(on: boolean) {
    if (this.ctx) this.crowd.gain.setTargetAtTime(on && this.enabled ? 0.05 : 0, this.ctx.currentTime, 0.4);
  }

  play(cue: Cue) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    switch (cue) {
      case 'stick':
        return this.burst(t, 2600, 0.05, 0.5);
      case 'shot':
        this.burst(t, 1500, 0.11, 0.9);
        return this.tone(t, 160, 0.09, 0.4, 'triangle');
      case 'save':
        return this.burst(t, 420, 0.16, 0.9);
      case 'hit':
        this.tone(t, 85, 0.18, 0.7, 'sine');
        return this.burst(t, 240, 0.14, 0.6);
      case 'whistle':
        this.tone(t, 2900, 0.35, 0.12, 'square');
        return this.tone(t, 3050, 0.35, 0.12, 'square');
      case 'horn':
        return this.horn(t, 0.9);
      case 'goal':
        this.horn(t, 1.6);
        return this.swell(t, 0.5, 2.8);
      case 'against':
        return this.swell(t, 0.12, 1.2);
    }
  }

  private envelope(t: number, level: number, seconds: number): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    gain.connect(this.out);
    return gain;
  }

  private tone(t: number, frequency: number, seconds: number, level: number, type: OscillatorType) {
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.connect(this.envelope(t, level, seconds));
    osc.start(t);
    osc.stop(t + seconds);
  }

  private burst(t: number, frequency: number, seconds: number, level: number) {
    const source = this.ctx!.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx!.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.2;
    source.connect(filter).connect(this.envelope(t, level, seconds));
    source.start(t, Math.random());
    source.stop(t + seconds);
  }

  private horn(t: number, seconds: number) {
    this.tone(t, 185, seconds, 0.22, 'sawtooth');
    this.tone(t, 233, seconds, 0.18, 'sawtooth');
  }

  private swell(t: number, level: number, seconds: number) {
    const source = this.ctx!.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx!.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.5;
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    source.connect(filter).connect(gain).connect(this.out);
    source.start(t);
    source.stop(t + seconds);
  }
}
