import React, { useState } from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundEngine } from '../game/audio';

interface PWAInstallButtonProps {
  variant?: 'hero' | 'compact' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'hero' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <span className="text-xs font-semibold text-emerald-400">
          App Installed
        </span>
      );
    }
    return null;
  }

  const handleClick = async () => {
    soundEngine.playUiClick();
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'compact'
      ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#22D3EE]/15 hover:bg-[#22D3EE]/25 text-[#22D3EE] border border-[#22D3EE]/45 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer'
      : variant === 'settings'
        ? 'inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer'
        : 'inline-flex items-center gap-2 px-5 py-3 rounded-md bg-[#0E1826]/95 hover:bg-[#17263A] text-white border border-slate-500/60 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button onClick={() => void handleClick()} className={buttonClass}>
        <Download className="w-4 h-4" />
        Install App
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070D]/80 p-4 pointer-events-auto"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="hud-panel-strong rounded-md w-full max-w-md p-6 text-left space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-xl font-bold text-white">Install Light Wars AR</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Add the game to your home screen for fullscreen launch and faster loading.
                </p>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-200">
              {isIOS ? (
                <div className="rounded bg-slate-900/80 border border-slate-700/50 p-3.5 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-[#22D3EE]">
                    <Share className="w-3.5 h-3.5" /> iPhone / iPad (Safari)
                  </div>
                  <p>1. Tap the <strong>Share</strong> button in the Safari toolbar.</p>
                  <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                  <p>3. Tap <strong>Add</strong> in the top-right corner.</p>
                </div>
              ) : (
                <>
                  <div className="rounded bg-slate-900/80 border border-slate-700/50 p-3.5 space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-[#22D3EE]">
                      <Smartphone className="w-3.5 h-3.5" /> Android (Chrome)
                    </div>
                    <p>1. Tap the <strong>Menu (⋮)</strong> icon in Chrome.</p>
                    <p>2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                  </div>
                  <div className="rounded bg-slate-900/80 border border-slate-700/50 p-3.5 space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-[#F59E0B]">
                      <Monitor className="w-3.5 h-3.5" /> Desktop (Chrome / Edge)
                    </div>
                    <p>Click the <strong>Install</strong> icon inside the browser address bar to launch in a standalone window.</p>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B12] font-semibold text-sm cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
