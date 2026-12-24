// Saves the whole site on the device, so the games work with no internet.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.ready.then(() => {
    const note = document.querySelector<HTMLElement>('#offline-ready');
    if (note) note.hidden = false;
  });
  // Once installed as an app, ask the browser not to clear saved scores.
  if (matchMedia('(display-mode: standalone)').matches) void navigator.storage?.persist?.();
}
