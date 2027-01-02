/**
 * Open World Audio System
 *
 * Uses the 47 open-source CC BY-SA 3.0 voxel sound effects from
 * luanti-org/minetest_game (bundled in /public/sounds/, see LICENSE.txt).
 * Keeps the licensed samples and global mute toggle. The local mixer
 * balances clip levels, trims silent edges and limits overlapping effects.
 */

import { sounds } from '../audio/soundManager';
import type { SoundMaterial } from './blocks';
import { measureSample, spatialMix, type SampleWindow, type SoundPoint } from './openWorldAudioMix';

const STEP_CLIPS: Record<SoundMaterial, string[]> = {
  grass: ['default_grass_footstep.1.ogg', 'default_grass_footstep.2.ogg', 'default_grass_footstep.3.ogg'],
  dirt: ['default_dirt_footstep.1.ogg', 'default_dirt_footstep.2.ogg'],
  sand: ['default_sand_footstep.1.ogg', 'default_sand_footstep.2.ogg', 'default_sand_footstep.3.ogg'],
  gravel: ['default_gravel_footstep.1.ogg', 'default_gravel_footstep.2.ogg'],
  snow: ['default_snow_footstep.1.ogg', 'default_snow_footstep.2.ogg'],
  ice: ['default_ice_footstep.1.ogg', 'default_ice_footstep.2.ogg'],
  stone: ['default_hard_footstep.1.ogg', 'default_hard_footstep.2.ogg', 'default_hard_footstep.3.ogg'],
  wood: ['default_wood_footstep.1.ogg', 'default_wood_footstep.2.ogg'],
  leaves: ['default_grass_footstep.1.ogg', 'default_grass_footstep.2.ogg'],
  metal: ['default_metal_footstep.1.ogg'],
  glass: ['default_glass_footstep.ogg'],
  water: ['default_water_footstep.1.ogg', 'default_water_footstep.2.ogg'],
};

const HIT_CLIPS: Record<SoundMaterial, string[]> = {
  grass: ['default_dig_crumbly.ogg', 'default_dig_snappy.ogg'],
  dirt: ['default_dig_crumbly.ogg'],
  sand: ['default_dig_crumbly.ogg'],
  gravel: ['default_gravel_dig.1.ogg'],
  snow: ['default_snow_footstep.1.ogg', 'default_dig_crumbly.ogg'],
  ice: ['default_ice_dig.1.ogg'],
  stone: ['default_dig_cracky.1.ogg', 'default_dig_cracky.2.ogg'],
  wood: ['default_dig_choppy.1.ogg', 'default_dig_choppy.2.ogg'],
  leaves: ['default_dig_snappy.ogg'],
  metal: ['default_dig_metal.ogg'],
  glass: ['default_glass_footstep.ogg'],
  water: ['default_water_footstep.1.ogg', 'default_water_footstep.2.ogg'],
};

const BREAK_CLIPS: Record<SoundMaterial, string[]> = {
  grass: ['default_dug_node.1.ogg', 'default_grass_footstep.3.ogg'],
  dirt: ['default_dug_node.1.ogg', 'default_dug_node.2.ogg'],
  sand: ['default_gravel_dug.1.ogg'],
  gravel: ['default_gravel_dug.1.ogg', 'default_gravel_dug.2.ogg'],
  snow: ['default_snow_footstep.2.ogg', 'default_dug_node.1.ogg'],
  ice: ['default_ice_dug.ogg'],
  stone: ['default_dig_cracky.1.ogg', 'default_dig_cracky.2.ogg', 'default_dug_node.2.ogg'],
  wood: ['default_dig_choppy.1.ogg', 'default_dig_choppy.2.ogg'],
  leaves: ['default_dig_snappy.ogg'],
  metal: ['default_dug_metal.1.ogg'],
  glass: ['default_break_glass.1.ogg', 'default_break_glass.2.ogg'],
  water: ['default_water_footstep.2.ogg'],
};

const PLACE_CLIPS: Record<SoundMaterial, string[]> = {
  grass: ['default_place_node.1.ogg', 'default_place_node.2.ogg'],
  dirt: ['default_place_node.1.ogg', 'default_place_node.3.ogg'],
  sand: ['default_place_node.2.ogg'],
  gravel: ['default_place_node.3.ogg'],
  snow: ['default_snow_footstep.1.ogg'],
  ice: ['default_place_node_hard.1.ogg'],
  stone: ['default_place_node_hard.1.ogg', 'default_place_node_hard.2.ogg'],
  wood: ['default_place_node.2.ogg', 'default_place_node.3.ogg'],
  leaves: ['default_grass_footstep.2.ogg'],
  metal: ['default_place_node_metal.1.ogg'],
  glass: ['default_place_node_hard.2.ogg'],
  water: ['default_water_footstep.1.ogg'],
};

interface DecodedClip { buffer: AudioBuffer; window: SampleWindow }

class OpenWorldAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private buffers = new Map<string, DecodedClip>();
  private loading = new Map<string, Promise<DecodedClip | null>>();
  private lastVariant = new WeakMap<string[], string>();
  private voices = new Set<AudioBufferSourceNode>();
  private volume = 1;
  private generation = 0;
  private listener = { x: 0, y: 0, z: 0 };
  private yaw = 0;
  private underwater = false;

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      const ctx = this.ctx;
      const lowCut = ctx.createBiquadFilter();
      lowCut.type = 'highpass';
      lowCut.frequency.value = 65;
      this.tone = ctx.createBiquadFilter();
      this.tone.type = 'lowpass';
      this.tone.frequency.value = this.underwater ? 900 : 16000;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 16;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.13;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      lowCut.connect(this.tone);
      this.tone.connect(compressor);
      compressor.connect(ctx.destination);
      this.master.connect(lowCut);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  public setVolume(value: number) {
    this.volume = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.025);
  }

  public updateListener(position: SoundPoint, yaw: number, underwater: boolean) {
    this.listener.x = position.x;
    this.listener.y = position.y;
    this.listener.z = position.z;
    this.yaw = yaw;
    if (underwater !== this.underwater) {
      this.underwater = underwater;
      if (this.tone && this.ctx) this.tone.frequency.setTargetAtTime(underwater ? 900 : 16000, this.ctx.currentTime, 0.08);
    }
  }

  private pinkNoise?: AudioBuffer;
  private rainHiss?: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };
  private rainBody?: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };
  private snowWind?: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };

  private ensurePinkNoise(ctx: AudioContext): AudioBuffer {
    if (this.pinkNoise) return this.pinkNoise;
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    // Paul Kellet pink-noise approximation for natural rain & wind timbre.
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    this.pinkNoise = buffer;
    return buffer;
  }

  private createAmbientVoice(ctx: AudioContext, type: BiquadFilterType, frequency: number, q = 0.7, pan = 0) {
    const source = ctx.createBufferSource();
    source.buffer = this.ensurePinkNoise(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const panner = pan && typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = pan;
      source.connect(filter).connect(gain).connect(panner).connect(this.master!);
    } else {
      source.connect(filter).connect(gain).connect(this.master!);
    }
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      panner?.disconnect();
    };
    return { source, filter, gain };
  }

  private fadeOutVoice(
    voice: { source: AudioBufferSourceNode; gain: GainNode } | undefined,
    ctx: AudioContext
  ) {
    if (!voice) return;
    voice.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    try { voice.source.stop(ctx.currentTime + 0.65); } catch { /* already stopped */ }
  }

  public weather(
    raining: boolean,
    covered: boolean,
    legacyThunder = false,
    snowAmount = 0,
    rainAmount = raining ? 1 : 0,
    thunderAmount = 0
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const muted = !sounds.isEnabled() || this.volume === 0;
    if (muted || (!raining && snowAmount <= 0.01)) {
      this.fadeOutVoice(this.rainHiss, ctx);
      this.fadeOutVoice(this.rainBody, ctx);
      this.fadeOutVoice(this.snowWind, ctx);
      this.rainHiss = undefined;
      this.rainBody = undefined;
      this.snowWind = undefined;
      return;
    }

    const now = ctx.currentTime;
    if (raining && rainAmount > 0.01) {
      if (!this.rainHiss) {
        this.rainHiss = this.createAmbientVoice(ctx, 'bandpass', 2800, 0.45);
        this.rainHiss.source.start();
      }
      if (!this.rainBody) {
        this.rainBody = this.createAmbientVoice(ctx, 'lowpass', 900, 0.5);
        this.rainBody.source.start();
      }
      const stormBoost = 1 + thunderAmount * 0.45;
      // Under a roof: lowpass muffles rain into a cozy indoor patter on the ceiling.
      this.rainHiss.filter.frequency.setTargetAtTime(covered ? 920 : 3200 + thunderAmount * 700, now, 0.25);
      this.rainHiss.gain.gain.setTargetAtTime((covered ? 0.04 : 0.18) * rainAmount * stormBoost, now, 0.28);
      this.rainBody.filter.frequency.setTargetAtTime(covered ? 340 : 880, now, 0.25);
      this.rainBody.gain.gain.setTargetAtTime((covered ? 0.09 : 0.2) * rainAmount * stormBoost, now, 0.28);
    } else {
      this.fadeOutVoice(this.rainHiss, ctx);
      this.fadeOutVoice(this.rainBody, ctx);
      this.rainHiss = undefined;
      this.rainBody = undefined;
    }

    if (snowAmount > 0.02) {
      if (!this.snowWind) {
        this.snowWind = this.createAmbientVoice(ctx, 'bandpass', 360, 1.4);
        this.snowWind.source.start();
      }
      const gust = 310 + Math.sin(now * 0.55) * 95 + thunderAmount * 140;
      this.snowWind.filter.frequency.setTargetAtTime(covered ? 190 : gust, now, 0.35);
      this.snowWind.gain.gain.setTargetAtTime((covered ? 0.025 : 0.09) * snowAmount * (1 + thunderAmount * 0.4), now, 0.35);
    } else {
      this.fadeOutVoice(this.snowWind, ctx);
      this.snowWind = undefined;
    }

    if (legacyThunder) this.thunder(24, 0, covered);
  }

  public thunder(distance: number, pan: number, covered: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.master || !sounds.isEnabled() || this.volume === 0) return;
    // Compress real sound travel time slightly so thunder arrives crisply after the flash.
    const delay = 0.12 + Math.min(0.65, distance / 80);
    const distAtten = Math.max(0.32, 1 - distance / 90);
    const start = ctx.currentTime + delay;

    // 1. Sharp mid-high electric crack
    const crack = this.createAmbientVoice(ctx, 'lowpass', covered ? 480 : 1450, 0.6, pan);
    crack.gain.gain.setValueAtTime(0, start);
    crack.gain.gain.linearRampToValueAtTime((covered ? 0.38 : 0.85) * distAtten, start + 0.035);
    crack.gain.gain.exponentialRampToValueAtTime(0.001, start + 0.85);
    crack.source.start(start);
    crack.source.stop(start + 0.9);

    // 2. Deep rolling sub-rumble
    const rumble = this.createAmbientVoice(ctx, 'lowpass', covered ? 140 : 210, 0.8, pan * 0.65);
    rumble.gain.gain.setValueAtTime(0, start + 0.02);
    rumble.gain.gain.linearRampToValueAtTime((covered ? 0.7 : 1.25) * distAtten, start + 0.14);
    rumble.gain.gain.linearRampToValueAtTime((covered ? 0.42 : 0.72) * distAtten, start + 0.95);
    rumble.gain.gain.exponentialRampToValueAtTime(0.001, start + 3.4);
    rumble.source.start(start);
    rumble.source.stop(start + 3.45);
  }

  public stop() {
    this.rainHiss = undefined;
    this.rainBody = undefined;
    this.snowWind = undefined;
    this.generation++;
    for (const voice of this.voices) { try { voice.stop(); } catch { /* already ended */ } }
    this.voices.clear();
    this.updateListener(this.listener, this.yaw, false);
  }

  public preload() {
    if (!this.ensureCtx()) return;
    const all = new Set<string>(['player_damage.ogg']);
    for (const dict of [STEP_CLIPS, HIT_CLIPS, BREAK_CLIPS, PLACE_CLIPS]) {
      for (const list of Object.values(dict)) for (const file of list) all.add(file);
    }
    for (const file of all) void this.loadClip(file);
  }

  private async loadClip(file: string): Promise<DecodedClip | null> {
    const existing = this.buffers.get(file);
    if (existing) return existing;
    const inflight = this.loading.get(file);
    if (inflight) return inflight;
    const promise = (async () => {
      try {
        const res = await fetch(`/sounds/${file}`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const ctx = this.ctx;
        if (!ctx) return null;
        const buffer = await ctx.decodeAudioData(arr);
        const decoded = { buffer, window: measureSample(buffer) };
        this.buffers.set(file, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(file);
      }
    })();
    this.loading.set(file, promise);
    return promise;
  }

  private playClip(file: string, volume: number, pitchMin: number, pitchMax: number, maxDuration: number, point?: SoundPoint) {
    if (!sounds.isEnabled() || this.volume === 0) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.master) return;
    const generation = this.generation;
    const requestedAt = performance.now();
    const master = this.master;
    const spatial = point ? spatialMix(this.listener, this.yaw, point) : { pan: 0, attenuation: 1 };
    const trigger = (b: DecodedClip) => {
      // Loading shouldn't release a burst of stale digging/step sounds after
      // a pause, mute, or world transition.
      if (generation !== this.generation || !sounds.isEnabled() || this.volume === 0 || performance.now() - requestedAt > 160) return;
      if (ctx.state !== 'running' || this.voices.size >= 12) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = b.buffer;
        const pitch = pitchMin + Math.random() * (pitchMax - pitchMin);
        src.playbackRate.value = pitch;
        const sampleTime = Math.min(b.window.end - b.window.start, maxDuration * pitch);
        if (sampleTime <= 0.005) return;
        const duration = sampleTime / pitch;
        const gain = ctx.createGain();
        const now = ctx.currentTime;
        const amp = volume * b.window.gain * spatial.attenuation * (0.94 + Math.random() * 0.12);
        const fadeIn = Math.min(0.004, duration * 0.1);
        const fadeOut = Math.min(0.035, duration * 0.25);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(amp, now + fadeIn);
        gain.gain.setValueAtTime(amp, now + duration - fadeOut);
        gain.gain.linearRampToValueAtTime(0, now + duration);
        src.connect(gain);
        const pan = spatial.pan && typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
        if (pan) {
          pan.pan.value = spatial.pan;
          gain.connect(pan);
          pan.connect(master);
        } else gain.connect(master);
        src.onended = () => {
          this.voices.delete(src);
          src.disconnect();
          gain.disconnect();
          pan?.disconnect();
        };
        this.voices.add(src);
        try { src.start(now, b.window.start, sampleTime); }
        catch (error) { this.voices.delete(src); src.disconnect(); gain.disconnect(); pan?.disconnect(); throw error; }
      } catch {
        // Browser/autoplay errors must not interfere with game input.
      }
    };
    const cached = this.buffers.get(file);
    if (cached) {
      if (ctx.state === 'suspended') void ctx.resume().then(() => trigger(cached)).catch(() => {});
      else trigger(cached);
    } else void this.loadClip(file).then((loaded) => { if (loaded) trigger(loaded); });
  }

  private pick(list: string[]): string {
    const previous = this.lastVariant.get(list);
    if (list.length <= 1) return list[0];
    // Exclude the just-played variant rather than repeating the same sample.
    const index = list.indexOf(previous ?? '');
    const n = Math.floor(Math.random() * (list.length - (index >= 0 ? 1 : 0)));
    const file = list[index >= 0 && n >= index ? n + 1 : n];
    this.lastVariant.set(list, file);
    return file;
  }

  public playStep(mat: SoundMaterial, volume = 0.32) {
    this.playClip(this.pick(STEP_CLIPS[mat] ?? STEP_CLIPS.stone), volume, 0.94, 1.09, mat === 'water' ? 0.44 : 0.37);
  }

  public playHit(mat: SoundMaterial, point?: SoundPoint) {
    this.playClip(this.pick(HIT_CLIPS[mat] ?? HIT_CLIPS.stone), 0.32, 0.92, 1.09, 0.25, point);
  }

  public playBreak(mat: SoundMaterial, point?: SoundPoint) {
    this.playClip(this.pick(BREAK_CLIPS[mat] ?? BREAK_CLIPS.stone), 0.61, 0.88, 1.04, 0.56, point);
  }

  public playPlace(mat: SoundMaterial, point?: SoundPoint) {
    this.playClip(this.pick(PLACE_CLIPS[mat] ?? PLACE_CLIPS.stone), 0.46, 0.94, 1.1, 0.32, point);
  }

  public playSplash() {
    this.playClip(this.pick(STEP_CLIPS.water), 0.54, 0.91, 1.07, 0.95);
  }

  public playDamage() {
    this.playClip('player_damage.ogg', 0.55, 0.94, 1.06, 0.5);
  }
}

export const openWorldAudio = new OpenWorldAudio();
