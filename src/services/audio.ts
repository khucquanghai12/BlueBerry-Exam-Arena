// Pure Web Audio API engine: Chill Lofi chord pad + 8-bit SFX (zero mp3 assets required)

class BlueberryAudioEngine {
  private ctx: AudioContext | null = null;
  private lofiTimer: number | null = null;
  private lofiGain: GainNode | null = null;
  private lofiEnabled = false;
  private sfxEnabled = true;
  private lofiVolume = 0.28;
  private sfxVolume = 0.55;
  private chordIndex = 0;

  private ensureContext(): AudioContext | null {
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

  public setLofiVolume(v: number) {
    this.lofiVolume = Math.max(0, Math.min(1, v));
    if (this.lofiGain && this.ctx) {
      this.lofiGain.gain.setTargetAtTime(this.lofiVolume * 0.14, this.ctx.currentTime, 0.15);
    }
  }

  public setSfxVolume(v: number) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  public startLofi() {
    if (this.lofiEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.lofiEnabled = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.value = this.lofiVolume * 0.14;
    filter.connect(gain);
    gain.connect(ctx.destination);
    this.lofiGain = gain;

    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
    ];

    const playChord = () => {
      if (!this.lofiEnabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freqs = chords[this.chordIndex % chords.length];
      this.chordIndex += 1;

      freqs.forEach((f, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        noteGain.gain.setValueAtTime(0.0001, now);
        noteGain.gain.linearRampToValueAtTime(0.3 / freqs.length, now + 0.45);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + 3.6);
        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(now);
        osc.stop(now + 3.8);
      });
    };

    playChord();
    this.lofiTimer = window.setInterval(playChord, 3800);
  }

  public stopLofi() {
    this.lofiEnabled = false;
    if (this.lofiTimer !== null) {
      window.clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
    if (this.lofiGain && this.ctx) {
      this.lofiGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    delay = 0,
    volMult = 1
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    const peak = Math.max(0.001, this.sfxVolume * 0.12 * volMult);
    g.gain.setValueAtTime(peak, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public playCorrect() {
    this.tone(523.25, 0.09, 'square', 0, 0.9);
    this.tone(659.25, 0.09, 'square', 0.08, 0.9);
    this.tone(783.99, 0.16, 'square', 0.16, 1.0);
  }

  public playWrong() {
    this.tone(240, 0.13, 'sawtooth', 0, 0.85);
    this.tone(170, 0.22, 'sawtooth', 0.11, 0.85);
  }

  public playPop() {
    this.tone(600, 0.055, 'triangle', 0, 0.7);
  }

  public playWipe() {
    this.tone(820, 0.05, 'sine', 0, 0.8);
    this.tone(1040, 0.05, 'sine', 0.03, 0.5);
  }

  public playPowerUp() {
    this.tone(440, 0.07, 'triangle', 0, 0.9);
    this.tone(554.37, 0.07, 'triangle', 0.06, 0.9);
    this.tone(659.25, 0.07, 'triangle', 0.12, 0.9);
    this.tone(880, 0.18, 'triangle', 0.18, 1.0);
  }

  public playSabotageHit() {
    this.tone(310, 0.09, 'sawtooth', 0, 0.95);
    this.tone(210, 0.11, 'square', 0.07, 0.9);
    this.tone(140, 0.18, 'sawtooth', 0.14, 0.85);
  }

  public playShieldBlock() {
    this.tone(587.33, 0.08, 'triangle', 0, 0.9);
    this.tone(880, 0.14, 'sine', 0.06, 1.0);
  }

  public playFreeze() {
    this.tone(920, 0.08, 'sine', 0, 0.85);
    this.tone(740, 0.08, 'sine', 0.06, 0.8);
    this.tone(520, 0.16, 'triangle', 0.12, 0.85);
  }

  public playStart() {
    this.tone(440, 0.08, 'square', 0, 0.8);
    this.tone(660, 0.12, 'square', 0.09, 0.9);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, i === 3 ? 0.42 : 0.12, 'square', i * 0.11, 0.95));
  }
}

export const audioEngine = new BlueberryAudioEngine();
