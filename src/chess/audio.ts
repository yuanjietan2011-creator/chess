const MOVE_SOUND_URL = './assets/sounds/move.wav';
const CAPTURE_SOUND_URL = './assets/sounds/capture.wav';

class SoundManager {
  private audioCtx: AudioContext | null = null;
  private moveBuffer: AudioBuffer | null = null;
  private captureBuffer: AudioBuffer | null = null;
  private loadStarted = false;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public unlockAndPreload(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.loadStarted) return;
    this.loadStarted = true;

    void this.fetchAudioBuffer(MOVE_SOUND_URL, ctx).then((buf) => {
      if (buf) this.moveBuffer = buf;
    });
    void this.fetchAudioBuffer(CAPTURE_SOUND_URL, ctx).then((buf) => {
      if (buf) this.captureBuffer = buf;
    });
  }

  private async fetchAudioBuffer(url: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arrayBuf = await res.arrayBuffer();
      return await ctx.decodeAudioData(arrayBuf);
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public play(captured: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const buffer = captured ? this.captureBuffer : this.moveBuffer;
    if (buffer) {
      try {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        return;
      } catch {
        // Fall through to synthesized sound if buffer playback fails
      }
    }

    this.playSynth(ctx, captured);
  }

  private playSynth(ctx: AudioContext, captured: boolean): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (captured) {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.085);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.055);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }
}

export const soundManager = new SoundManager();
