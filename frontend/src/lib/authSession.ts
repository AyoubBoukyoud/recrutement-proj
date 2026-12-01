import { deleteCookie } from '@/lib/cookies';
import { readStorage, removeStorage, writeStorage, STORAGE_KEYS } from '@/lib/storage';

let redirectStarted = false;

/** Écran où un compte sans numéro confirmé est envoyé (voir EnsurePhoneIsVerified). */
export const VERIFY_PHONE_PATH = '/verify-phone';

/**
 * Un 403 `phone_unverified` : la session est bonne, mais le compte n'a pas
 * encore confirmé de numéro. On le note dans la session stockée (pour que
 * PhoneVerificationGate le sache au prochain rendu) et on envoie sur l'écran
 * de confirmation. Un emprunt de session n'arrive jamais ici : l'API le laisse
 * passer.
 */
export function requirePhoneVerification(): void {
  if (typeof window === 'undefined' || redirectStarted) return;
  if (window.location.pathname === VERIFY_PHONE_PATH) return;

  const user = readStorage<Record<string, unknown> | null>(STORAGE_KEYS.auth, null);
  if (user) writeStorage(STORAGE_KEYS.auth, { ...user, phoneVerified: false });

  redirectStarted = true;
  window.location.assign(VERIFY_PHONE_PATH);
}

/**
 * Close a stale browser session after an authenticated API request returns
 * 401. A 403 is deliberately not handled here: it is an authorization error,
 * not proof that the session expired.
 */
export function recoverFromUnauthorized(): void {
  if (typeof window === 'undefined' || redirectStarted) return;

  redirectStarted = true;
  removeStorage(STORAGE_KEYS.auth);
  removeStorage(STORAGE_KEYS.token);
  deleteCookie('as_role');
  deleteCookie('as_uid');
  window.location.assign('/auth-phone?reason=session_expired');
}
