/**
 * Tiny WebAudio chiptune layer. Created on the Enter gesture; a gentle
 * pentatonic square-wave loop over a triangle bass, with a blip SFX for UI.
 */
export class Chiptune {
  private ctx: AudioContext;
  private master: GainNode;
  private timer: number | null = null;
  private step = 0;
  enabled = true;

  constructor() {
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.16;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
  }

  private note(freq: number, time: number, dur: number, type: OscillatorType, gain: number) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(gain, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  start() {
    if (this.timer !== null) return;
    void this.ctx.resume();
    // A-minor pentatonic: A C D E G
    const lead = [440, 0, 523.25, 587.33, 0, 659.25, 587.33, 0, 523.25, 0, 440, 0, 392, 440, 0, 0];
    const bass = [110, 0, 0, 0, 130.81, 0, 0, 0, 98, 0, 0, 0, 110, 0, 146.83, 0];
    const stepDur = 0.22;
    const tick = () => {
      const t = this.ctx.currentTime + 0.05;
      const i = this.step % 16;
      const l = lead[i];
      const b = bass[i];
      if (l) this.note(l, t, stepDur * 1.6, "square", 0.05);
      if (b) this.note(b, t, stepDur * 3.2, "triangle", 0.12);
      if (i % 4 === 2) this.note(2400 + Math.random() * 400, t, 0.03, "square", 0.008);
      this.step++;
    };
    this.timer = window.setInterval(tick, stepDur * 1000);
  }

  blip(freq = 880) {
    if (!this.enabled) return;
    this.note(freq, this.ctx.currentTime + 0.01, 0.09, "square", 0.06);
  }

  /** low landing thud */
  thud() {
    if (!this.enabled) return;
    this.note(120, this.ctx.currentTime + 0.01, 0.16, "triangle", 0.22);
    this.note(70, this.ctx.currentTime + 0.02, 0.2, "sine", 0.18);
  }

  /** quiet split-flap clatter */
  rattle(n = 10) {
    if (!this.enabled) return;
    const t0 = this.ctx.currentTime + 0.02;
    for (let i = 0; i < n; i++) {
      this.note(1400 + ((i * 311) % 500), t0 + i * 0.035, 0.02, "square", 0.012);
    }
  }

  /** distant thunder rumble */
  thunder() {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + 0.05;
    this.note(52, t, 1.6, "triangle", 0.22);
    this.note(38, t + 0.12, 2.0, "sine", 0.26);
    this.note(64, t + 0.3, 1.1, "triangle", 0.1);
  }

  /** public single tone (beat machine, previews) */
  tone(freq: number, dur = 0.22, type: OscillatorType = "square", gain = 0.05) {
    if (!this.enabled) return;
    this.note(freq, this.ctx.currentTime + 0.01, dur, type, gain);
  }

  /** one steam-engine chug tick */
  chug() {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + 0.01;
    this.note(82 + Math.random() * 18, t, 0.05, "square", 0.05);
  }

  /** two-tone train whistle */
  whistle() {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + 0.02;
    this.note(932, t, 0.42, "triangle", 0.09);
    this.note(740, t + 0.16, 0.5, "triangle", 0.09);
  }

  /** water plunk + reel splash */
  plunk() {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + 0.01;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.18);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  /** tractor-beam zap: rising sweep */
  zap() {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + 0.02;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(1500, t + 0.55);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.65);
  }

  /** low zombie groan */
  groan() {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + 0.02;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.9);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 1.2);
  }

  /** success arpeggio */
  arp() {
    if (!this.enabled) return;
    const t = this.ctx.currentTime + 0.02;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.note(f, t + i * 0.09, 0.18, "square", 0.06));
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.master.gain.linearRampToValueAtTime(on ? 0.16 : 0, this.ctx.currentTime + 0.15);
  }

  dispose() {
    if (this.timer !== null) window.clearInterval(this.timer);
    void this.ctx.close();
  }
}
