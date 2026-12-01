'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { isProtectedPath } from '@/lib/protectedRoutes';
import { VERIFY_PHONE_PATH } from '@/lib/authSession';

/**
 * Un compte sans numéro confirmé (connexion Google) n'entre dans aucun espace
 * tant qu'il n'en a pas confirmé un : l'API le lui refuse de toute façon
 * (403 `phone_unverified`), autant l'envoyer directement sur /verify-phone
 * plutôt que de laisser l'écran se remplir d'erreurs. Un emprunt de session
 * par un administrateur n'est pas concerné.
 */
export function PhoneVerificationGate() {
  const { user, token, isLoading, impersonator } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const mustVerify = !isLoading && !!user && !!token && !impersonator && user.phoneVerified === false;

  useEffect(() => {
    if (mustVerify && isProtectedPath(pathname)) router.replace(VERIFY_PHONE_PATH);
  }, [mustVerify, pathname, router]);

  return null;
}
