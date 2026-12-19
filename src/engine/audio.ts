/**
 * Lightweight optional Web Audio sound effects for UI clicks, spawning, and save/load.
 * No external audio files needed; starts muted-safe until first user gesture.
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(freq: number, duration = 0.08, type: OscillatorType = 'triangle', volume = 0.06): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.08, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.playTone(380, 0.05, 'triangle', 0.045);
  }

  public playSpawn(): void {
    this.playTone(520, 0.09, 'sine', 0.055);
  }

  public playSave(): void {
    this.playTone(440, 0.07, 'triangle', 0.05);
    setTimeout(() => this.playTone(660, 0.11, 'triangle', 0.05), 60);
  }
}

export const soundManager = new SoundManager();
