export class YardAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private ambience?: GainNode;
  private noise?: AudioBuffer;
  private muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  wake() {
    if (this.muted) return;
    if (!this.ctx) {
      if (!window.AudioContext) return;
      try {
        const ctx = new AudioContext();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = 0.74;
        this.master.connect(ctx.destination);
        this.ambience = ctx.createGain();
        this.ambience.gain.value = 0.62;
        this.ambience.connect(this.master);

        this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const breeze = ctx.createBufferSource();
        breeze.buffer = this.noise;
        breeze.loop = true;
        const windTone = ctx.createBiquadFilter();
        windTone.type = 'bandpass';
        windTone.frequency.value = 320;
        windTone.Q.value = 0.42;
        const windGain = ctx.createGain();
        windGain.gain.value = 0.19;
        breeze.connect(windTone).connect(windGain).connect(this.ambience);
        const drift = ctx.createOscillator();
        drift.frequency.value = 0.116;
        const driftDepth = ctx.createGain();
        driftDepth.gain.value = 0.095;
        drift.connect(driftDepth).connect(windGain.gain);
        for (const frequency of [48.8, 73.24]) {
          const drone = ctx.createOscillator();
          drone.type = 'sine';
          drone.frequency.value = frequency;
          const gain = ctx.createGain();
          gain.gain.value = frequency < 60 ? 0.034 : 0.014;
          drone.connect(gain).connect(this.ambience);
          drone.start();
        }
        breeze.start();
        drift.start();
      } catch { return; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  mute(muted: boolean) {
    this.muted = muted;
    if (!muted) this.wake();
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.74, this.ctx.currentTime, 0.055);
  }

  room(level: number) {
    if (this.ctx && this.ambience) this.ambience.gain.setTargetAtTime(level, this.ctx.currentTime, 0.19);
  }

  private tone(frequency: number, end: number, duration: number, volume: number, delay = 0, type: OscillatorType = 'sine') {
    if (!this.ctx || !this.master || this.muted) return;
    const time = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, time);
    osc.frequency.exponentialRampToValueAtTime(end, time + duration);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(volume, time + Math.min(0.045, duration * 0.32));
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(env).connect(this.master);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private crunch(frequency: number, duration: number, volume: number) {
    if (!this.ctx || !this.master || !this.noise || this.muted) return;
    const time = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    source.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.77;
    env.gain.setValueAtTime(0.001, time);
    env.gain.exponentialRampToValueAtTime(volume, time + 0.018);
    env.gain.exponentialRampToValueAtTime(0.001, time + duration);
    source.connect(filter).connect(env).connect(this.master);
    source.start(time, Math.random() * 2, duration);
  }

  step(inside: boolean, running: boolean) {
    this.crunch((inside ? 510 : 840) + Math.random() * 230, inside ? 0.11 : 0.19, running ? 0.19 : 0.13);
    if (inside) this.tone(95, 63, 0.095, 0.11);
  }

  collect(garland: boolean) {
    this.tone(590, 592, 0.27, 0.15, 0, 'triangle');
    this.tone(880, 876, 0.48, 0.12, 0.095);
    if (garland) this.tone(1319, 1319, 0.58, 0.11, 0.18);
  }

  hang(index: number) {
    const frequency = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25][index % 7];
    this.tone(frequency, frequency, 0.38, 0.115, 0, 'triangle');
    this.tone(frequency * 2, frequency * 2, 0.28, 0.044, 0.035);
  }

  purr() {
    for (let i = 0; i < 5; i++) this.tone(56 + (i % 2) * 6, 42, 0.22, 0.115, i * 0.119, 'triangle');
    this.tone(444, 314, 0.22, 0.036, 0.02, 'triangle');
  }

  near() {
    this.tone(64, 42, 0.26, 0.14);
    this.tone(70, 40, 0.22, 0.09, 0.19);
  }

  door() {
    this.crunch(250, 0.54, 0.34);
    this.tone(118, 39, 0.64, 0.19, 0.02, 'triangle');
  }

  finish(won: boolean) {
    this.room(0.06);
    if (won) {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((note, index) => this.tone(note, note, 0.82, 0.11, index * 0.155, 'triangle'));
    } else {
      this.tone(152, 70, 1.2, 0.18);
      this.tone(76, 35, 1.4, 0.13, 0.23);
    }
  }

  dispose() {
    if (this.ctx) void this.ctx.close().catch(() => undefined);
  }
}