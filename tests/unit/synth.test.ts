/* Every synthesized effect and every music track runs against a fake Web Audio context without throwing, and
   never ramps a gain or frequency to zero or below (exponential ramps throw on that in real browsers). */
import { describe, it, expect } from 'vitest';
import { initSynth, sfx, music } from '../../src/core/synth';

function fakeCtx() {
  const calls = { notes: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime: () => undefined, setTargetAtTime: () => undefined, cancelScheduledValues: () => undefined,
    exponentialRampToValueAtTime: (v: number) => { if (!(v > 0)) throw new Error('exponential ramp to ' + v); },
  });
  const node = () => ({ connect: (n: unknown) => n });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: node(),
    createDynamicsCompressor: () => ({ ...node(), threshold: param(), ratio: param() }),
    createGain: () => ({ ...node(), gain: param() }),
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createOscillator: () => { calls.notes++; return { ...node(), type: 'sine', frequency: param(), detune: param(), start: () => undefined, stop: () => undefined }; },
    createBufferSource: () => ({ ...node(), buffer: null, loop: false, start: () => undefined, stop: () => undefined }),
    createBiquadFilter: () => ({ ...node(), type: 'lowpass', Q: param(), frequency: param() }),
  };
  return { ctx: ctx as unknown as AudioContext, calls };
}

describe('synth', () => {
  it('plays every effect', () => {
    const { ctx, calls } = fakeCtx();
    initSynth(() => ctx, () => false, () => true);
    for (const [name, f] of Object.entries(sfx)) {
      if (name === 'cast') for (const el of ['fire', 'water', 'thunder', 'wind', 'earth', 'light', 'dark', 'none']) (f as (e: string) => void)(el);
      else (f as (i: number) => void)(3);
    }
    expect(calls.notes).toBeGreaterThan(50);
  });
  it('makes no sound when muted', () => {
    const { ctx, calls } = fakeCtx();
    initSynth(() => ctx, () => true, () => true);
    sfx.win(); sfx.hit(); sfx.cast('fire');
    expect(calls.notes).toBe(0);
  });
  it('schedules every music track', () => {
    const { ctx, calls } = fakeCtx();
    initSynth(() => ctx, () => false, () => true);
    for (const t of ['village', 'story', 'explore', 'battle', 'boss']) {
      (music as unknown as { name: string; start(): void; tick(): void }).name = t;
      (music as unknown as { start(): void }).start();
      for (let i = 0; i < 40; i++) { (ctx as unknown as { currentTime: number }).currentTime += 0.25; (music as unknown as { tick(): void }).tick(); }
    }
    music.stop();
    expect(calls.notes).toBeGreaterThan(200);
  });
});
