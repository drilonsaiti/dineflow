export function registerServiceWorker() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    // The build id in the URL changes on every deploy, so the browser installs
    // the new worker, which clears pages cached by the previous build.
    const version = encodeURIComponent(process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev');
    const register = () => {
        navigator.serviceWorker.register(`/sw.js?v=${version}`).catch(() => {
            // Non-fatal — app works fully without it, just without install/offline-shell perks.
        });
    };
    // This runs from a React effect, which is often after `load` has already
    // fired; waiting for it then would mean never registering.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, {once: true});
}
