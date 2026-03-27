// Sound manager — Web Audio API hooks
// Sounds are named and played through AudioContext once assets are available.
// Until sound files are provided, all methods are safe no-ops.

export type SoundKey =
  | 'reel_spin'
  | 'reel_stop'
  | 'win_small'
  | 'win_big'
  | 'win_mega'
  | 'scatter_land'
  | 'free_spins_enter'
  | 'free_spins_exit'
  | 'button_press'
  | 'coin_collect'
  | 'ambient_carnival';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SoundKey, AudioBuffer>();
  private gainNode: GainNode | null = null;
  private reelLoopSource: AudioBufferSourceNode | null = null;
  private _muted = false;

  /** Call once user has interacted with the page (required by browser autoplay policy). */
  init(): void {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.gainNode = this.ctx.createGain();
    this.gainNode.connect(this.ctx.destination);
    this.gainNode.gain.value = 0.8;
  }

  /** Load a sound file and cache it under the given key. */
  async load(key: SoundKey, url: string): Promise<void> {
    if (!this.ctx) return;
    try {
      const resp = await fetch(url);
      const arrayBuffer = await resp.arrayBuffer();
      const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
      this.buffers.set(key, audioBuffer);
    } catch {
      // Sound assets not yet available — silent fail, no-op playback
    }
  }

  play(key: SoundKey, options: { loop?: boolean; volume?: number } = {}): AudioBufferSourceNode | null {
    if (this._muted || !this.ctx || !this.gainNode) return null;
    const buffer = this.buffers.get(key);
    if (!buffer) return null;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = options.loop ?? false;

    if (options.volume !== undefined) {
      const gainNode = this.ctx.createGain();
      gainNode.gain.value = options.volume;
      source.connect(gainNode);
      gainNode.connect(this.gainNode);
    } else {
      source.connect(this.gainNode);
    }

    source.start();
    return source;
  }

  startReelSpin(): void {
    if (this.reelLoopSource) return;
    this.reelLoopSource = this.play('reel_spin', { loop: true, volume: 0.5 }) ?? null;
  }

  stopReelSpin(): void {
    if (!this.reelLoopSource) return;
    try { this.reelLoopSource.stop(); } catch { /* already stopped */ }
    this.reelLoopSource = null;
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(value: boolean) {
    this._muted = value;
    if (this.gainNode) {
      this.gainNode.gain.value = value ? 0 : 0.8;
    }
    if (value) this.stopReelSpin();
  }

  resume(): void {
    this.ctx?.resume();
  }
}
