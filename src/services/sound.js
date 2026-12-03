class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.72;
    this.activeVoices = 0;
    this.maxVoices = 14;
  }

  ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  canPlay() {
    if (this.muted || this.volume <= 0.01) return false;
    this.ensureContext();
    return Boolean(this.ctx) && this.activeVoices < this.maxVoices;
  }

  trackVoice(duration) {
    this.activeVoices++;
    setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, duration * 1000 + 30);
  }

  playTone(freqStart, freqEnd, duration, type = 'square', gainScale = 0.24, delay = 0) {
    if (!this.canPlay()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    const peak = Math.max(0.001, this.volume * gainScale);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
    this.trackVoice(duration + delay);
  }

  playNoise(duration, filterFreq = 900, gainScale = 0.2, delay = 0) {
    if (!this.canPlay()) return;
    const now = this.ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = this.ctx.createGain();
    const peak = Math.max(0.001, this.volume * gainScale);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + duration);
    this.trackVoice(duration + delay);
  }

  uiClick() {
    this.playTone(620, 900, 0.055, 'square', 0.14);
  }

  errorBuzz() {
    this.playTone(190, 120, 0.14, 'sawtooth', 0.18);
  }

  kick() {
    this.playTone(195, 65, 0.12, 'triangle', 0.34);
    this.playNoise(0.07, 650, 0.18);
  }

  gkSave() {
    this.playTone(340, 540, 0.12, 'square', 0.24);
    this.playNoise(0.08, 950, 0.22);
  }

  bounce() {
    this.playTone(240, 140, 0.07, 'sine', 0.18);
  }

  dash() {
    this.playTone(280, 580, 0.14, 'sawtooth', 0.15);
    this.playNoise(0.11, 1400, 0.11);
  }

  slide() {
    this.playNoise(0.24, 1100, 0.22);
    this.playTone(150, 75, 0.18, 'triangle', 0.14);
  }

  bump() {
    this.playTone(130, 60, 0.09, 'square', 0.18);
  }

  whistle(long = false) {
    const dur = long ? 0.55 : 0.26;
    this.playTone(2850, 2750, dur, 'sine', 0.17);
    this.playTone(3020, 2920, dur, 'triangle', 0.11);
  }

  powerActivate() {
    this.playTone(320, 960, 0.22, 'sawtooth', 0.2);
    this.playTone(640, 1280, 0.26, 'square', 0.16, 0.07);
    this.playNoise(0.18, 1800, 0.16, 0.05);
  }

  packOpen() {
    const notes = [392, 493.88, 587.33, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.03, 0.14, 'square', 0.18, idx * 0.08);
    });
  }

  rewardFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.16, 'triangle', 0.22, idx * 0.09);
    });
  }

  goalCelebration() {
    this.whistle(true);
    this.playNoise(1.45, 720, 0.34, 0.1);
    this.playNoise(1.25, 1200, 0.22, 0.22);
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0.08, 0.18, 0.28, 0.4, 0.56, 0.68];
    const durs = [0.1, 0.1, 0.12, 0.15, 0.12, 0.35];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, durs[idx], 'square', 0.22, times[idx]);
    });
  }

  fireworkLaunch() {
    this.playTone(220, 760, 0.36, 'sine', 0.11);
  }

  fireworkBurst() {
    this.playNoise(0.28, 1350, 0.22);
    this.playTone(160, 48, 0.18, 'triangle', 0.2);
  }
}

export const sound = new SoundEngine();
