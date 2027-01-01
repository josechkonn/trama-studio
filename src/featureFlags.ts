export interface FeatureFlags {
  tripoAi: boolean;
  youtube: boolean;
  instagram: boolean;
}

const DEFAULTS: FeatureFlags = {
  tripoAi: false,
  youtube: true,
  // Off until it is checked with a real account: Instagram repeats its robot check at sign-in.
  instagram: false,
};

function readFlagOverride(envKey: string, storageKey: string): boolean | null {
  const envVal = (import.meta.env as Record<string, string | undefined>)[envKey];
  if (envVal === '1' || envVal === 'true') return true;
  if (envVal === '0' || envVal === 'false') return false;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === '1' || stored === 'true') return true;
    if (stored === '0' || stored === 'false') return false;
  } catch {}
  return null;
}

export const FEATURE_FLAGS: FeatureFlags = {
  tripoAi: readFlagOverride('VITE_FF_TRIPO_AI', 'trama_ff_tripo_ai') ?? DEFAULTS.tripoAi,
  youtube: readFlagOverride('VITE_FF_YOUTUBE', 'trama_ff_youtube') ?? DEFAULTS.youtube,
  instagram: readFlagOverride('VITE_FF_INSTAGRAM', 'trama_ff_instagram') ?? DEFAULTS.instagram,
};
