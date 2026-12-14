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
    const clock = t * (mix ? 2 : 6) * (0.25 + phase) + phase;
    const tick = Math.floor(clock);
    if (tick && (!mix || phase < 0.27 * weight)) {
      change(tick);
      gain += (mix ? 0.85 : 0.68) * sampleSigned(key, tick) * (1 - (clock - tick));
      if (!mix) g.dy += 0.18 * sampleSigned(key, tick + 9);
    }
  }

  if (mode === "breath" || mix) {
    const swell = Math.sin(t * 1.65 - y * 4 + x * 2 + 0.5 * Math.sin(t * 0.8 + x * 5));
    const a = swell * weight * (mix ? 0.32 : 1);
    gain += 0.46 * a;
    g.scale *= 1 + 0.18 * a * ramp;
    g.dy -= 0.48 * a * ramp;
  }

  // Scene coordinates keep the pulse continuous as it crosses face boundaries.
  if (mode === "flow" || mix) {
    const front = (t / (mix ? 5.7 : 2.85)) % 1 * 1.65 - 0.22;
    const distance = y - front + 0.055 * Math.sin(9*x + t) + 0.09*x;
    const pulse = Math.exp(-Math.pow(distance / 0.063, 2)) * (mix ? 0.8 : 1);
    gain += 2.6 * pulse - 0.62 * Math.exp(-Math.pow((distance + 0.11) / 0.085, 2));
    g.dy += 0.52 * pulse;
    if (pulse > 0.22 + 0.28 * phase) change(Math.floor(t * 8));
  }

  if (mode === "glitch" || mix) {
    const interval = mix ? 2.85 : 1.32;
    const event = Math.floor(t / interval);
    const seed = hash32(settings.seed ^ Math.imul(event + 1, 0x85ebca77));
    const age = t - event * interval - 0.15 - 0.38 * hash32(seed) / uint32Range;
    if (age >= 0 && age < 0.55) {
      const strip = Math.floor(y * 36);
      const center = 0.5 + 0.3 * sampleSigned(seed, 13);
      const strength = Math.sin(Math.PI * age / 0.55) * weight;
      const jump = sampleSigned(seed ^ strip, Math.floor(age * 11));
      if (Math.abs(y - center - age * 0.14) < 0.105 + 0.025 * jump) {
        if (phase < 0.24 * strength) return null;
        g.dx += 2.7 * jump * strength;
        gain += (0.55 + jump) * strength;
        if (phase > 0.51) change(Math.floor(t * 11));
      }
    }
  }
  if (gain !== 1) g.color = glyphColor(parseInt(g.color.slice(1,3),16), Math.max(0, 1 + ramp * (gain - 1)));
  return g;
}
