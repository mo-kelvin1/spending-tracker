import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

// The browser may offer installation before React has rendered, so listen from the start.
let offer: InstallEvent | null = null;
let onOffer = () => {};
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e as InstallEvent;
  onOffer();
});
window.addEventListener('appinstalled', () => {
  offer = null;
  onOffer();
});

/** Shown only when the browser can install the app. */
export function InstallButton() {
  const [ready, setReady] = useState(!!offer);
  useEffect(() => {
    onOffer = () => setReady(!!offer);
    onOffer();
    return () => {
      onOffer = () => {};
    };
  }, []);
  if (!ready) return null;
  return (
    <button
      className="install"
      onClick={() => {
        offer?.prompt();
        offer = null; // an offer can only be used once
        setReady(false);
      }}
    >
      Install app
    </button>
  );
}

export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div className="banner" role="status">
      A new version is ready.
      <button onClick={() => updateServiceWorker(true)}>Update now</button>
      <button onClick={() => setNeedRefresh(false)}>Later</button>
    </div>
  );
}
