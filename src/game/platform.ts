export type MobilePlatform = 'ios' | 'android' | 'desktop';

/**
 * Pure platform detection helper covering iPhone, iPad, iPadOS (which reports
 * a Macintosh user-agent with maxTouchPoints > 1), Android phones/tablets, and desktop.
 */
export function detectMobilePlatform(
  userAgent: string,
  maxTouchPoints = 0
): MobilePlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }
  // iPadOS 13+ Safari reports "Macintosh" in UA while exposing multi-touch
  if (/macintosh/.test(ua) && maxTouchPoints > 1) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

/**
 * Determines whether the app is running as an installed home-screen PWA
 * (Android standalone/fullscreen or iOS navigator.standalone).
 */
export function isStandaloneDisplayMode(
  matchesStandalone: boolean,
  matchesFullscreen: boolean,
  iosNavigatorStandalone: boolean
): boolean {
  return matchesStandalone || matchesFullscreen || iosNavigatorStandalone;
}

export interface DeviceCapabilitySignals {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  reducedMotion?: boolean;
  isMobile?: boolean;
}

/**
 * Heuristically identifies low-end / budget hardware so the game automatically
 * scales down canvas fill-rate, particle density, and continuous decorative CSS
 * animations for silky-smooth frame pacing across all devices.
 */
export function detectLowEndDevice(signals: DeviceCapabilitySignals): boolean {
  if (signals.reducedMotion) return true;
  if (
    typeof signals.deviceMemory === 'number' &&
    signals.deviceMemory > 0 &&
    signals.deviceMemory <= 4
  ) {
    return true;
  }
  if (
    typeof signals.hardwareConcurrency === 'number' &&
    signals.hardwareConcurrency > 0 &&
    signals.hardwareConcurrency <= 4
  ) {
    return true;
  }
  return false;
}

/**
 * Computes an optimal Canvas2D backing pixel ratio so budget high-DPI phones
 * (often 3x DPR) do not waste 4x-9x GPU fill-rate on full-screen darkness masks.
 */
export function resolveTargetDpr(
  rawDpr: number,
  lowPowerMode: boolean,
  isMobile: boolean
): number {
  const safeDpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  if (lowPowerMode) {
    return Math.min(safeDpr, 1);
  }
  if (isMobile) {
    return Math.min(safeDpr, 1.35);
  }
  return Math.min(safeDpr, 2);
}

/**
 * Subtle tactile vibration helper for Android devices.
 * Safely no-ops on iOS Safari and desktop browsers without throwing.
 */
export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore restricted/unsupported vibration calls
  }
}
