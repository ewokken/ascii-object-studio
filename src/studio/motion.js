"use strict";

// Only the current glyph is changed. Material settings stay editable during playback.
const motion = { mode: "instability", time: 0, speed: 1, playing: false };
function animateGlyph(g, style, col, row, x, y) {
  const { mode, time: t } = motion;
  if (!t || mode === "off") return g;
  const mix = mode === "instability";
  const key = gridKey(style.effectSeed, col, row);
  const phase = hash32(key) / uint32Range;
  const ramp = Math.min(1, t * 5);
  const weight = style.part === "foundation" || style.part === "frame" ? 0.23 : 1;
  let gain = 1;
  function change(tick) {
    g.text = style.glyphs[hash32(key ^ Math.imul(tick, 0x9e3779b1)) % style.glyphs.length];
  }

  // Each cell has its own update frequency and persistence.
  if (mode === "noise" || mix) {
    const clock = t * (mix ? 1.15 : 1.5) * (0.25 + phase) + phase;
    const tick = Math.floor(clock);
    if (tick && (!mix || phase < 0.27 * weight)) {
      change(tick);
      gain += (mix ? 0.85 : 0.68) * sampleSigned(key, tick) * (1 - (clock - tick));
      if (!mix) g.dy += 0.18 * sampleSigned(key, tick + 9);
    }
  }

  // Slow, staggered signal losses. Positions and sizes stay fixed.
  if (mode === "signal" || mix) {
    const patch = gridKey(style.effectSeed, Math.floor(col / 4), Math.floor(row / 2));
    const clock = t * 0.32 + hash32(patch) / uint32Range;
    const step = Math.floor(clock);
    const envelope = Math.sin(Math.PI * (clock - step)) ** 4;
    const drift = sampleSigned(patch, step + 83) * envelope * weight;
    gain += (mix ? 0.36 : 0.74) * drift;
    if (phase < Math.abs(drift) * (mix ? 0.15 : 0.46)) {
      change(step + 9);
      if (drift < -0.5) gain *= 0.28;
    }
  }

  // Scene coordinates keep the pulse continuous as it crosses face boundaries.
  if (mode === "flow" || mix) {
    const front = (t / (mix ? 5.7 : 2.85)) % 1 * 1.65 - 0.22;
    const distance = y - front + 0.055 * Math.sin(9*x + t) + 0.09*x;
    const pulse = Math.exp(-Math.pow(distance / 0.063, 2)) * (mix ? 0.8 : 1);
    gain += 2.6 * pulse - 0.62 * Math.exp(-Math.pow((distance + 0.11) / 0.085, 2));
    if (!mix) g.dy += 0.52 * pulse;
    if (pulse > 0.22 + 0.28 * phase) change(Math.floor(t * 8));
  }

  if (mode === "glitch" || mix) {
    const interval = mix ? 2.85 : 1.32;
    const event = Math.floor(t / interval);
    const seed = hash32(settings.seed ^ Math.imul(event + 1, 0x85ebca77));
    const age = t - event * interval - 0.1 - (interval - 0.5) * seed / uint32Range;
    if (age >= 0 && age < 0.29) {
      const cx = 0.24 * sampleSigned(seed, 17);
      const cy = 0.52 + 0.19 * sampleSigned(seed, 13);
      const width = 0.066 + 0.038 * sampleSigned(seed, 33);
      if (Math.abs(x - cx) < width && Math.abs(y - cy) < 0.024) {
        const strength = weight * Math.sin(Math.PI * age / 0.29);
        const direction = (seed & 1) ? 1 : -1;
        if (seed % 3 !== 0) g.dx += direction * strength * (age < 0.17 ? 0.72 : -0.24);
        gain += strength * (phase < 0.32 ? -0.76 : 1.85);
        change(seed + Math.floor(age * 14));
      }
    }
  }
  if (gain !== 1) g.color = glyphColor(parseInt(g.color.slice(1,3),16), Math.max(0, 1 + ramp * (gain - 1)));
  return g;
}
