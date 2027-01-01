/** Measurements of a decoded sample, reused on every play of that clip. */
export interface SampleWindow { start: number; end: number; gain: number }

export function measureSample(buffer: Pick<AudioBuffer, 'numberOfChannels' | 'length' | 'sampleRate' | 'duration' | 'getChannelData'>): SampleWindow {
  const channels: Float32Array[] = [];
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c);
    channels.push(samples);
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  }
  if (peak < 0.0001) return { start: 0, end: buffer.duration, gain: 1 };
  // Relative threshold keeps quiet playable texture while removing silence.
  const edge = Math.max(0.0001, peak * 0.025);
  let first = buffer.length, last = -1;
  for (const samples of channels) {
    for (let i = 0; i < samples.length; i++) {
      if (Math.abs(samples[i]) >= edge) { first = Math.min(first, i); break; }
    }
    for (let i = samples.length - 1; i >= 0; i--) {
      if (Math.abs(samples[i]) >= edge) { last = Math.max(last, i); break; }
    }
  }
  return {
    start: Math.max(0, first / buffer.sampleRate - 0.006),
    end: Math.min(buffer.duration, (last + 1) / buffer.sampleRate + 0.042),
    // Normalize headroom but don't excessively amplify exceptionally quiet clips.
    gain: Math.max(0.45, Math.min(4.5, 0.72 / peak)),
  };
}

export type SoundPoint = { x: number; y: number; z: number };

export function spatialMix(listener: SoundPoint, yaw: number, point: SoundPoint) {
  const dx = point.x - listener.x, dy = point.y - listener.y, dz = point.z - listener.z;
  const distance = Math.hypot(dx, dy, dz);
  const horizontal = Math.hypot(dx, dz);
  const pan = horizontal > 0.01 ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / horizontal : 0;
  return { pan: Math.max(-0.8, Math.min(0.8, pan * 0.8)), attenuation: Math.max(0.18, 1 / (1 + Math.max(0, distance - 1) * 0.18)) };
}
