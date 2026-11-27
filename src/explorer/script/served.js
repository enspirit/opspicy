// Whether the page is served: by the server of the explorer, which answers a few calls from the
// same origin (running a case, calling an operation, saving the review). The page finds out by
// asking `/api/health` once, when it came over http(s); a file asks nothing. What it answers
// (`name`, `target`, `protected`, `modes`, `mode`) is kept, and `opspicy:served` tells when it is
// known. A page that is not served says so with nothing, and reads as it always did.

let health = null;

/** What the server said of itself; nothing when the page is not served, or while it is not known. */
const served = () => health;

/** What the server answered: its status and its JSON (nothing when it was not JSON); nothing at all when it did not answer. */
async function serverFetch(path, init) {
  try {
    const response = await fetch(path, init);
    let data = null;
    try {
      data = await response.json();
    } catch {
      /* not JSON */
    }
    return { status: response.status, data };
  } catch {
    return null;
  }
}

/** Whether an answer is the one of a server of the explorer: 200 and a JSON record. */
const isHealth = (answer) => Boolean(answer) && answer.status === 200 && Boolean(answer.data) && typeof answer.data === 'object' && !Array.isArray(answer.data);

/** Asked once; settled when it is known whether the page is served, with the answer or with nothing. */
const servedKnown = (async () => {
  if (!/^https?:$/.test(location.protocol)) return null;
  const answer = await serverFetch('/api/health');
  health = isHealth(answer) ? answer.data : null;
  document.dispatchEvent(new Event('opspicy:served'));
  return health;
})();

/** The host of the system the suite runs against, as the server says it. */
const servedHost = () => {
  try {
    return health ? new URL(health.target).host : '';
  } catch {
    return '';
  }
};
