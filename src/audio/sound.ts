import type { Cue } from './cues';
import { GOAL_SONG } from './song';

/** All sounds are synthesised here; there are no recordings. */
export class Sound {
  enabled = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private to!: AudioNode; // where the current cue goes: straight out, or a bit to one side
  private crowd!: GainNode;
  private noise!: AudioBuffer;
  private edges!: GainNode;
  private music!: GainNode;
  private nextClap = 0;
  private nextOoh = 0;
  private nextChord = 0;
  private chord = 0;
  private playing = false;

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
    this.to = this.out;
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

    // Blades on ice: the same noise, much brighter, as loud as the controlled skater is fast.
    const ice = ctx.createBufferSource();
    ice.buffer = this.noise;
    ice.loop = true;
    const hiss = ctx.createBiquadFilter();
    hiss.type = 'bandpass';
    hiss.frequency.value = 3800;
    hiss.Q.value = 0.9;
    this.edges = ctx.createGain();
    this.edges.gain.value = 0;
    ice.connect(hiss).connect(this.edges).connect(this.out);
    ice.start(0, 0.7);

    this.music = ctx.createGain();
    this.music.gain.value = 0;
    this.music.connect(this.out);
  }

  /** Called every frame while a match is on screen. `mood` 0..1, `skating` 0..1. */
  follow(mood: number, skating: number) {
    if (!this.ctx || !this.playing) return;
    const t = this.ctx.currentTime;
    const on = this.enabled ? 1 : 0;
    this.crowd.gain.setTargetAtTime(on * (0.05 + mood * 0.17), t, mood > 0.5 ? 0.15 : 0.8);
    this.edges.gain.setTargetAtTime(on * skating * 0.035, t, 0.08);
    // Two slow claps, three quick ones: the hall carries a good attack.
    if (this.enabled && mood > 0.3 && t > this.nextClap) {
      const beat = 0.3;
      for (const at of [0, 2, 4, 5, 6]) this.clap(t + 0.05 + at * beat, Math.min(0.16, mood * 0.2));
      this.nextClap = t + beat * 8;
    }
  }

  /** Quiet chords under the story. */
  score(on: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(on && this.enabled ? 0.5 : 0, t, on ? 1.2 : 0.5);
    if (!on || !this.enabled || t < this.nextChord) return;
    const chords = [[110, 164.81, 261.63], [87.31, 174.61, 220], [130.81, 196, 329.63], [98, 146.83, 246.94]];
    for (const frequency of chords[this.chord++ % chords.length]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      osc.detune.value = (Math.random() - 0.5) * 8;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 2.2);
      gain.gain.linearRampToValueAtTime(0.0001, t + 7.5);
      osc.connect(gain).connect(this.music);
      osc.start(t);
      osc.stop(t + 7.6);
    }
    this.nextChord = t + 5.6;
  }

  private clap(t: number, level: number) {
    for (let i = 0; i < 3; i++) this.burst(t + Math.random() * 0.035, 1300 + Math.random() * 700, 0.07, level);
  }

  /** Murmur and blades are only there while a match is on screen. */
  setCrowd(on: boolean) {
    this.playing = on;
    if (!this.ctx || on) return;
    this.crowd.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    this.edges.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }

  /** `pan` -1..1: where it happens, seen from the stands. */
  play(cue: Cue, pan = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    this.to = this.out;
    if (pan && this.ctx.createStereoPanner) {
      const side = this.ctx.createStereoPanner();
      side.pan.value = pan;
      side.connect(this.out);
      this.to = side;
    }
    this.sing(cue, t);
    this.to = this.out;
  }

  private sing(cue: Cue, t: number) {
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
      case 'boards':
        this.tone(t, 120, 0.1, 0.35, 'triangle');
        return this.burst(t, 700, 0.12, 0.5);
      case 'post':
        this.tone(t, 1480, 0.5, 0.2, 'sine');
        return this.tone(t, 2230, 0.35, 0.12, 'sine');
      case 'whistle':
        this.tone(t, 2900, 0.35, 0.12, 'square');
        return this.tone(t, 3050, 0.35, 0.12, 'square');
      case 'horn':
        return this.horn(t, 0.9);
      case 'goal':
        this.horn(t, 0.6);
        this.song(t);
        return this.swell(t, 0.5, 2.8);
      case 'away':
        // Not our hall: no organ, but our block is there.
        this.horn(t, 0.35);
        this.swell(t, 0.4, 2.4);
        for (const at of [0, 2, 4, 5, 6]) this.clap(t + 0.5 + at * 0.24, 0.16);
        return;
      case 'against':
        this.voices(t, [175, 131], 1.5, 0.1);
        return this.swell(t, 0.1, 1.2);
      case 'cheer':
        return this.swell(t, 0.42, 2.2);
      case 'ooh':
        // Shots can come in quick succession; one breath at a time.
        if (t < this.nextOoh) return;
        this.nextOoh = t + 2.2;
        return this.voices(t + 0.12, [220, 165], 1.1, 0.09);
      case 'boo':
        return this.voices(t + 0.2, [147, 139], 1.8, 0.1);
      case 'scrape':
        this.burst(t, 5200, 0.26, 0.2);
        return this.burst(t + 0.03, 2900, 0.3, 0.12);
    }
  }

  private envelope(t: number, level: number, seconds: number): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    gain.connect(this.to);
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

  /** The hall's organ: three pipes per note. */
  private song(t: number) {
    for (const { at, seconds, pitch } of GOAL_SONG) {
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.0001, t + at);
      gain.gain.linearRampToValueAtTime(0.055, t + at + 0.015);
      gain.gain.setValueAtTime(0.055, t + at + seconds - 0.03);
      gain.gain.linearRampToValueAtTime(0.0001, t + at + seconds);
      gain.connect(this.out);
      for (const [i, pipe] of [1, 2, 3].entries()) {
        const osc = this.ctx!.createOscillator();
        osc.type = i ? 'sine' : 'triangle';
        osc.frequency.value = pitch * pipe;
        osc.connect(gain);
        osc.start(t + at);
        osc.stop(t + at + seconds);
      }
    }
  }

  /** Many throats on one vowel, sliding from the first pitch to the second. */
  private voices(t: number, [from, to]: [number, number], seconds: number, level: number) {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.16);
    gain.gain.setValueAtTime(level, t + seconds * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    gain.connect(this.to);
    const mouths = [[430, 5], [820, 7]].map(([frequency, q]) => {
      const mouth = ctx.createBiquadFilter();
      mouth.type = 'bandpass';
      mouth.frequency.value = frequency;
      mouth.Q.value = q;
      mouth.connect(gain);
      return mouth;
    });
    for (let i = 0; i < 9; i++) {
      const osc = ctx.createOscillator();
      const own = (i % 3 === 2 ? 0.5 : 1) * (0.94 + Math.random() * 0.12);
      const late = Math.random() * 0.12;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(from * own, t);
      osc.frequency.linearRampToValueAtTime(to * own, t + seconds);
      for (const mouth of mouths) osc.connect(mouth);
      osc.start(t + late);
      osc.stop(t + seconds);
    }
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
    source.connect(filter).connect(gain).connect(this.to);
    source.start(t);
    source.stop(t + seconds);
  }
}
