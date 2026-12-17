// Ajustes visuais opcionais por level. Sem ajustes, prevalece a hora e o clima.
export function validateAtmosphere(value) {
  if (value == null) return true;
  if (typeof value !== 'object' || Array.isArray(value)) return false;
  for (const [key, v] of Object.entries(value)) {
    if (key === 'color' || key === 'fogColor') { if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return false; }
    else if (key === 'visibility') { if (typeof v !== 'number' || !Number.isFinite(v) || v < 5 || v > 500) return false; }
    else if (key === 'fogIntensity') { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) return false; }
    else if (key === 'brightness') { if (typeof v !== 'number' || !Number.isFinite(v) || v < .1 || v > 3) return false; }
    else return false;
  }
  return true;
}

// A exposição controla a claridade final de toda a imagem, inclusive luzes locais.
export function atmosphereExposure(exposure, atmosphere = {}) {
  return validateAtmosphere(atmosphere) ? exposure * (atmosphere.brightness ?? 1) : exposure;
}

// Distâncias do renderizador são medidas a partir da câmera, que fica a ~26 m do chão.
export function atmosphereFog(near, far, atmosphere = {}) {
  const a = validateAtmosphere(atmosphere) ? atmosphere : {};
  const end = a.visibility === undefined ? far : 26 + a.visibility;
  if (a.fogIntensity === 0) return { near: 100000, far: 200000 };
  if (a.fogIntensity !== undefined) return { near: Math.max(0, 26 + Math.max(0, end - 26) * (1 - a.fogIntensity)), far: end };
  if (a.visibility !== undefined) return { near: Math.max(0, Math.min(end - 1, near * end / far)), far: end };
  return { near, far };
}
