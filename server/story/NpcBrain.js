// Personagem da história: fica no seu posto, olha para quem chega perto e volta ao lugar se for empurrado.
import { CivilianBrain } from '../ai/CivilianBrain.js';

export class StoryNpcBrain extends CivilianBrain {
  update(c, dt) {
    if (c.down) return null;   // ferido deitado: não rasteja
    const dx = c.home.x - c.x, dz = c.home.z - c.z, d = Math.hypot(dx, dz); if (d > .4) return [dx / d, dz / d, 1.4];
    super.update(c, dt); return null;
  }
}
