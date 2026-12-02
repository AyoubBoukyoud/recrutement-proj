// Où atterrit chaque rôle après connexion — partagé entre la redirection de
// racine (session déjà ouverte) et l'écran OTP (session qui vient de s'ouvrir),
// pour que les deux ne divergent jamais.
//
// Recruteur, agent et administrateur vivent dans cette même application, sous
// /recruiter, /agent et /admin — proxy.ts est ce qui les protège par
// rôle.

import type { UserRole } from './types';
import { COMPLETE_PROFILE_PATH } from './profileCompletion';

export function destinationForRole(role: UserRole): string {
  switch (role) {
    case 'candidate':
      // The "complete your profile" page reads the dossier from the server and
      // moves on by itself: to the wizard step that is still required, to the
      // dashboard at 100 %, or it shows what is left. (This used to read the
      // step from this browser's storage, which sent a returning candidate on a
      // new device to step 1 of a dossier they had already filled in.)
      return COMPLETE_PROFILE_PATH;
    case 'employer':
      return '/recruiter';
    case 'admin':
      return '/admin';
    case 'agent':
      return '/agent';
    case 'centre':
      return '/amud/centre/dashboard';
  }
}
