class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(next: boolean) {
    this.enabled = next;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delaySec = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playDiceRoll() {
    this.playTone(220, 0.05, 'triangle', 0.06, 0);
    this.playTone(290, 0.05, 'triangle', 0.06, 0.06);
    this.playTone(360, 0.06, 'triangle', 0.07, 0.12);
    this.playTone(440, 0.08, 'sine', 0.07, 0.18);
  }

  public playSixRolled() {
    this.playTone(523.25, 0.1, 'triangle', 0.09, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.09, 0.08);
    this.playTone(783.99, 0.18, 'sine', 0.11, 0.16);
  }

  public playStep() {
    this.playTone(480, 0.055, 'sine', 0.06, 0);
  }

  public playCapture() {
    this.playTone(320, 0.08, 'sawtooth', 0.07, 0);
    this.playTone(170, 0.18, 'triangle', 0.1, 0.07);
  }

  public playSafe() {
    this.playTone(587.33, 0.12, 'sine', 0.07, 0);
    this.playTone(880, 0.14, 'sine', 0.06, 0.07);
  }

  public playHomeFinish() {
    this.playTone(523.25, 0.11, 'sine', 0.08, 0);
    this.playTone(659.25, 0.11, 'sine', 0.08, 0.09);
    this.playTone(783.99, 0.14, 'sine', 0.09, 0.18);
    this.playTone(1046.5, 0.24, 'triangle', 0.1, 0.27);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.1, idx * 0.11);
    });
  }
}

export const soundFX = new SoundManager();
