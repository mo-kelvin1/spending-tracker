import { useSyncExternalStore } from 'react';
import App from './App';
import { UpdateBanner } from './components/pwa';
import { getDbState, openDb, subscribeDb } from './lib/db';

/** Waits for the database, then shows the app. */
export default function Root() {
  const db = useSyncExternalStore(subscribeDb, getDbState);
  return (
    <>
      <UpdateBanner />
      {db.status === 'opening' && <div className="splash muted">Opening your data…</div>}
      {db.status === 'elsewhere' && (
        <div className="splash">
          <h1>Open in another tab</h1>
          <p className="muted">The tracker is already open in another tab or window. Only one can use your data at a time.</p>
          <button className="primary" onClick={() => openDb(true)}>
            Use it here
          </button>
        </div>
      )}
      {db.status === 'error' && (
        <div className="splash">
          <h1>Couldn't open your data</h1>
          <p className="muted">{db.message}</p>
          <button className="primary" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      )}
      {db.status === 'ready' && (
        <>
          {db.saveError && (
            <div className="banner bad" role="alert">
              Your last change wasn't saved: {db.saveError}
            </div>
          )}
          {!db.persistent && (
            <div className="banner bad" role="alert">
              This browser window can't store data, so everything will be gone when you close it. Use a normal (not private) window, or back up from the Import tab.
            </div>
          )}
          <App data={db.data} />
        </>
      )}
    </>
  );
}
