// Falas dos NPCs: balão em cima de quem fala e a voz, abafada pelo rádio quando há esquadrão. O texto vem do servidor
// e corresponde a algo que a IA realmente percebeu ou decidiu.
import { S } from '../core/state.js';
import { label } from './effects.js';
import { dv, pv } from '../audio/audio.js';
import { voiceSfx, hushSfx } from '../audio/sfx.js';

export function speak(id, text, radio = 0, dur = 1.5, voice = null) {
  const c = S.charMap.get(id); if (!c) return; hush(id); label(text, c, 0, 0, dur + .3, radio ? 'rad' : ''); S.labels[S.labels.length - 1].say = id;
  if (voice) voiceSfx(text, !!radio, voice, id, dv(c.x, c.z), pv(c.x));
}
// calou no meio: some o balão e a voz para
export function hush(id) { hushSfx(id); for (const L of S.labels) if (L.say === id) L.t = Math.min(L.t, .12); }
