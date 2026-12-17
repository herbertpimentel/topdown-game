// Transformações de filhos montados com um objeto do cenário.
export const sameAssembly = (a, b) => !!a?.attachmentRoot && a.attachmentRoot === b?.attachmentRoot;
export function syncAttachments(obs, moved) {
  const byId = new Map(obs.map(o => [o.id, o]));
  for (const o of obs) {
    if (!o.parentId || o.dead) continue;
    const p: any = byId.get(o.parentId), a = o.attachment; if (!p || p.dead || !a) continue;
    const angle = p.parentId ? (p.attachmentYaw || 0) : p.yaw !== undefined ? -(p.yaw - a.yaw) : ((p.turn || 0) - a.turn) * Math.PI / 2;
    const c = Math.cos(angle), s = Math.sin(angle), x = p.x + a.x * c - a.z * s, z = p.z + a.x * s + a.z * c, y = (p.y0 || 0) + a.y;
    const turn = ((a.childTurn + Math.round(angle / (Math.PI / 2))) % 4 + 4) % 4, delta = (turn - (o.turn || 0) + 4) % 4;
    if (delta & 1) [o.w, o.d] = [o.d, o.w]; o.turn = turn;
    if (Math.abs(o.x - x) < 1e-6 && Math.abs(o.z - z) < 1e-6 && Math.abs((o.y0 || 0) - y) < 1e-6 && Math.abs((o.attachmentYaw || 0) - angle) < 1e-6) continue;
    const height = o.h - (o.y0 || 0); o.x = x; o.z = z; o.y0 = y; o.h = y + height; o.attachmentYaw = angle; moved.add(o);
  }
}
