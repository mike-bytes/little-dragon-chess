export const SERVICE_WORKER_UPDATE_EVENT = 'service-worker-update-available';

function notifyUpdateAvailable(registration) {
  window.dispatchEvent(
    new CustomEvent(SERVICE_WORKER_UPDATE_EVENT, {
      detail: { registration },
    })
  );
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const baseUrl = import.meta.env.BASE_URL;
  const serviceWorkerUrl = baseUrl + 'sw.js';

  const register = () => {
    navigator.serviceWorker
      .register(serviceWorkerUrl, {
        scope: baseUrl,
        updateViaCache: 'none',
      })
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;

          installingWorker.addEventListener('statechange', () => {
            if (installingWorker.state !== 'installed') return;
            if (!navigator.serviceWorker.controller) return;

            // Do not refresh or interrupt the user. The app consumes this
            // event to show an update prompt and apply the update on demand.
            notifyUpdateAvailable(registration);
          });
        });

        // A waiting update may already exist from an earlier visit, for
        // example after the user dismissed the prompt. Surface it again.
        if (registration.waiting && navigator.serviceWorker.controller) {
          notifyUpdateAvailable(registration);
        }
      })
      .catch((error) => {
        console.warn('Service worker registration failed:', error);
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
