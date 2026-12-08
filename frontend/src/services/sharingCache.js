/** The last /sharing answer for each account on this device, so shared loans count offline. */
const KEY = (userId) => `spendwise.sharing.${userId}`;

export function readSharing(userId) {
  if (!userId) return null;
  try {
    return JSON.parse(localStorage.getItem(KEY(userId)));
  } catch {
    return null;
  }
}

export function saveSharing(userId, data) {
  try {
    localStorage.setItem(KEY(userId), JSON.stringify(data));
  } catch {
    /* storage full or blocked: keep it in memory only */
  }
}

/** Forget what was shared with this account on this device (on sign-out). */
export function forgetSharing(userId) {
  try {
    localStorage.removeItem(KEY(userId));
  } catch {
    /* nothing saved */
  }
}
