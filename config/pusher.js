import Pusher from 'pusher';

// Pusher (the instant notification pop-ups). 22 Dec 2026, GitHub clean-up: the secret comes only from the settings
// file (PUSHER_SECRET; it was written here and public on GitHub). The app id, key and cluster are not secret (the key
// is in the browser code anyway); they can be overridden there too.
// Without PUSHER_SECRET the server still runs: notifications are saved and show on the next bell / list load, only the
// instant pop-up is off (notificationService treats a failed push as best-effort).
const secret = process.env.PUSHER_SECRET;
let pusher;
if (secret) {
  pusher = new Pusher({
    appId: process.env.PUSHER_APP_ID || '1862105',
    key: process.env.PUSHER_KEY || '9a62ef4d6',
    secret,
    cluster: process.env.PUSHER_CLUSTER || 'ap2',
    useTLS: true,
    port: 443
  });
} else {
  console.warn("PUSHER_SECRET is missing in the server's settings file: instant notification pop-ups are off (notifications are still saved)");
  pusher = { trigger: async () => {} };
}

export default pusher;
