import React, { useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'title' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'title',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        return;
      }
      return;
    }
    setShowGuide(true);
  };

  // In title mode, suppress completely when already running as an installed app
  if (variant === 'title' && isInstalled) {
    return null;
  }

  // On desktop without native beforeinstallprompt, only show install guidance inside Settings
  if (variant === 'title' && !isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  const label = isInstallable
    ? 'Install App'
    : isIOS
      ? 'Install on iOS'
      : 'Install on Android';

  return (
    <>
      {variant === 'settings' ? (
        <div
          data-testid="pwa-install-row"
          className="flex items-center justify-between gap-3 py-1"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-stone-100">
              Install App (Android &amp; iOS)
            </div>
            <div className="text-xs text-stone-400">
              {isInstalled
                ? 'Running as an installed home-screen app with offline play.'
                : isInstallable
                  ? 'Add Hollowflame to your home screen for fullscreen offline play.'
                  : isIOS
                    ? 'Add to your iPhone or iPad Home Screen via Safari Share for fullscreen offline play.'
                    : 'Install on your phone or tablet for fullscreen home-screen launch and offline play.'}
            </div>
          </div>
          {isInstalled ? (
            <span className="px-3 py-1.5 rounded-[5px] bg-emerald-950/70 text-emerald-300 border border-emerald-500/35 text-xs font-bold whitespace-nowrap shrink-0">
              Installed
            </span>
          ) : (
            <button
              type="button"
              data-testid="pwa-install-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                void handleInstallClick();
              }}
              className="forge-cta px-3.5 py-2 min-h-[40px] rounded-[6px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              {isInstallable ? 'Install App' : isIOS ? 'iOS Guide' : 'How to Install'}
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          data-testid="pwa-install-title-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            void handleInstallClick();
          }}
          className="iron-btn px-3.5 py-3 landscape-compact:py-2 min-h-[46px] landscape-compact:min-h-[38px] rounded-[6px] text-sky-200 hover:text-sky-100 font-semibold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          style={{ borderColor: 'rgba(125, 211, 252, 0.35)' }}
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
            />
          </svg>
          <span>{label}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto"
          style={{ backgroundColor: 'rgba(4, 4, 8, 0.86)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Install Hollowflame on Android and iOS"
        >
          <div className="cave-panel w-full max-w-md max-h-[90dvh] overflow-y-auto touch-pan-y rounded-[8px] p-5 sm:p-6">
            <span className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t border-l border-amber-400/45" aria-hidden="true" />
            <span className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t border-r border-amber-400/45" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l border-amber-400/45" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r border-amber-400/45" aria-hidden="true" />

            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Hollowflame app icon"
                  className="w-11 h-11 rounded-[6px] border border-amber-500/40 shrink-0"
                />
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold tracking-wide text-amber-100 leading-tight">
                    Install Hollowflame
                  </h3>
                  <p className="text-xs text-stone-400">
                    Fullscreen home-screen app &amp; offline play
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close install guide"
                onClick={() => setShowGuide(false)}
                className="iron-btn px-3 py-1.5 min-h-[36px] rounded-[6px] text-stone-200 hover:text-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Close
              </button>
            </div>

            <div className="brass-divider mb-4" aria-hidden="true" />

            <div className="space-y-4 text-xs sm:text-sm text-stone-300">
              <div className="space-y-1.5">
                <div className="font-display font-bold text-amber-300 tracking-wide">
                  iPhone &amp; iPad (Safari)
                </div>
                <ol className="list-decimal list-inside space-y-1 text-stone-300">
                  <li>
                    Tap the <strong className="text-stone-100">Share</strong> button in
                    Safari&apos;s toolbar.
                  </li>
                  <li>
                    Scroll down and tap{' '}
                    <strong className="text-stone-100">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong className="text-stone-100">Add</strong>, then launch{' '}
                    <strong className="text-stone-100">Hollowflame</strong> from your Home
                    Screen for fullscreen play.
                  </li>
                </ol>
              </div>

              <div className="brass-divider" aria-hidden="true" />

              <div className="space-y-1.5">
                <div className="font-display font-bold text-sky-300 tracking-wide">
                  Android (Chrome / Edge / Samsung Internet)
                </div>
                <ol className="list-decimal list-inside space-y-1 text-stone-300">
                  <li>
                    Tap the browser menu (<strong className="text-stone-100">⋮</strong>) in
                    the top corner.
                  </li>
                  <li>
                    Tap <strong className="text-stone-100">Install app</strong> or{' '}
                    <strong className="text-stone-100">Add to Home screen</strong>.
                  </li>
                  <li>
                    Confirm <strong className="text-stone-100">Install</strong> to play
                    from your app drawer even offline.
                  </li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="forge-cta mt-5 w-full py-2.5 min-h-[44px] rounded-[6px] font-display font-bold text-sm tracking-wider uppercase cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      data-testid="offline-indicator"
      role="status"
      aria-live="polite"
      className="obsidian-plate fixed top-[max(0.5rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 pointer-events-none flex items-center gap-2 rounded-[6px] px-3 py-1 text-xs font-semibold text-amber-200 whitespace-nowrap"
    >
      <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
      Offline Mode · Playing from local cache
    </div>
  );
};
