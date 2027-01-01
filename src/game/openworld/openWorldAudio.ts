/**
 * Open World Audio System
 *
 * Uses the 47 open-source CC BY-SA 3.0 voxel sound effects from
 * luanti-org/minetest_game (bundled in /public/sounds/, see LICENSE.txt).
 * Respects the global SoundManager mute toggle and adds natural per-play
 * variant selection and subtle pitch jitter.
 */

import { sounds } from '../audio/soundManager';
import type { SoundMaterial } from './blocks';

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
  water: ['default_water_footstep.1.ogg'],
};

const BREAK_CLIPS: Record<SoundMaterial, string[]> = {
  grass: ['default_dug_node.1.ogg', 'default_grass_footstep.3.ogg'],
  dirt: ['default_dug_node.1.ogg', 'default_dug_node.2.ogg'],
  sand: ['default_gravel_dug.1.ogg'],
  gravel: ['default_gravel_dug.1.ogg', 'default_gravel_dug.2.ogg'],
  snow: ['default_snow_footstep.2.ogg', 'default_dug_node.1.ogg'],
  ice: ['default_ice_dug.ogg'],
  stone: ['default_dug_node.2.ogg', 'default_dig_cracky.2.ogg'],
  wood: ['default_dig_choppy.2.ogg', 'default_dug_node.1.ogg'],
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

class OpenWorldAudio {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private preloaded = false;

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public preload() {
    if (this.preloaded) return;
    this.preloaded = true;
    const all = new Set<string>(['player_damage.ogg']);
    for (const dict of [STEP_CLIPS, HIT_CLIPS, BREAK_CLIPS, PLACE_CLIPS]) {
      for (const list of Object.values(dict)) {
        for (const f of list) all.add(f);
      }
    }
    all.forEach((f) => {
      void this.loadClip(f);
    });
  }

  private async loadClip(file: string): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(file);
    if (existing) return existing;
    const inflight = this.loading.get(file);
    if (inflight) return inflight;

    const p = (async () => {
      try {
        const res = await fetch(`/sounds/${file}`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const ctx = this.ensureCtx();
        if (!ctx) return null;
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(file, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(file);
      }
    })();

    this.loading.set(file, p);
    return p;
  }

  private playClip(file: string, volume = 0.5, pitchMin = 0.92, pitchMax = 1.08) {
    if (!sounds.isEnabled()) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const buf = this.buffers.get(file);
    const trigger = (b: AudioBuffer) => {
      try {
        const src = ctx.createBufferSource();
        src.buffer = b;
        src.playbackRate.value = pitchMin + Math.random() * (pitchMax - pitchMin);
        const gain = ctx.createGain();
        gain.gain.value = volume;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
      } catch {
        // Ignore transient autoplay/context errors
      }
    };
    if (buf) {
      trigger(buf);
    } else {
      void this.loadClip(file).then((loaded) => {
        if (loaded) trigger(loaded);
      });
    }
  }

  private pick(list: string[]): string {
    return list[Math.floor(Math.random() * list.length)];
  }

  public playStep(mat: SoundMaterial, volume = 0.32) {
    this.playClip(this.pick(STEP_CLIPS[mat] ?? STEP_CLIPS.stone), volume, 0.9, 1.12);
  }

  public playHit(mat: SoundMaterial) {
    this.playClip(this.pick(HIT_CLIPS[mat] ?? HIT_CLIPS.stone), 0.38, 0.88, 1.08);
  }

  public playBreak(mat: SoundMaterial) {
    this.playClip(this.pick(BREAK_CLIPS[mat] ?? BREAK_CLIPS.stone), 0.58, 0.92, 1.06);
  }

  public playPlace(mat: SoundMaterial) {
    this.playClip(this.pick(PLACE_CLIPS[mat] ?? PLACE_CLIPS.stone), 0.5, 0.92, 1.08);
  }

  public playSplash() {
    this.playClip(this.pick(STEP_CLIPS.water), 0.48, 0.85, 1.15);
  }

  public playDamage() {
    this.playClip('player_damage.ogg', 0.55, 0.94, 1.06);
  }
}

export const openWorldAudio = new OpenWorldAudio();
