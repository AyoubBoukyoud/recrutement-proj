import { NextResponse, type NextRequest } from 'next/server';
import { isCandidatePath } from '@/lib/protectedRoutes';
import { PRESENTATION_COOKIE, presentationSecret, verifyPresentationGrant } from '@/lib/presentationGrant';
import { UPCOMING_CENTRE_BASE, upcomingCentrePage } from '@/lib/amud/timetable/paths';

/**
 * Duplicate Stitch-template pages, superseded by a functional rewrite. The
 * page component's own `redirect()` only produces a client-side RSC hint
 * here (this route group's layout is a client component), not a real HTTP
 * redirect — middleware is what actually sends the 307, and it can do so
 * before the auth gate below even runs.
 */
const LEGACY_REDIRECTS: Record<string, string> = {
  '/simulateur-salaire': '/salaire',
  '/cours-allemand': '/lecon-jour',
};

/**
 * Les maquettes marketing restent disponibles pour les revues de design,
 * mais uniquement quand quelqu'un les active volontairement. Un serveur
 * `next dev` utilisé devant un client doit suivre le même parcours public que
 * la production par défaut.
 */
const SHOW_PROTOTYPES = process.env.NEXT_PUBLIC_ENABLE_PROTOTYPES === '1';

/**
 * Les portails `/amud` sont des prototypes localStorage. Ils restent dans le
 * dépôt comme références de design, mais une URL de production ne doit pas
 * donner l'impression que leurs données sont réelles.
 */
function realDestinationForAmud(pathname: string): string | null {
  if (!SHOW_PROTOTYPES && pathname.startsWith('/amud/marketing/employers')) return '/employeurs';
  if (!SHOW_PROTOTYPES && pathname.startsWith('/amud/marketing')) return '/';
  if (!SHOW_PROTOTYPES && (pathname === '/amud' || pathname.startsWith('/amud/centre'))) return '/';
  if (!SHOW_PROTOTYPES && pathname.startsWith('/amud/admin')) return '/admin';
  if (!SHOW_PROTOTYPES && (pathname.startsWith('/amud/entreprise') || pathname === '/amud/employer')) return '/recruiter';
  if (!SHOW_PROTOTYPES && pathname.startsWith('/amud/commercial')) return '/agent';
  // Teacher, student and candidate portals only exist as fictional prototypes.
  if (!SHOW_PROTOTYPES && /^\/amud\/(teacher|student|candidat)(\/|$)/.test(pathname)) return '/';
  return null;
}

/**
 * Prototype pages (fictional data) need the build flag or a presentation grant
 * signed by Laravel for an administrator. A role cookie or a login alone never
 * unlocks them: cookies like `as_role` are set by the browser and can be forged.
 */
async function hasPrototypeAccess(request: NextRequest): Promise<boolean> {
  if (SHOW_PROTOTYPES) return true;
  return !!(await verifyPresentationGrant(request.cookies.get(PRESENTATION_COOKIE)?.value, presentationSecret()));
}

function isRecruiterPath(pathname: string) {
  return pathname.startsWith('/recruiter');
}

function isAgentPath(pathname: string) {
  return pathname.startsWith('/agent');
}

function isAdminPath(pathname: string) {
  return pathname.startsWith('/admin');
}

function redirectTo(request: NextRequest, targetPathname: string) {
  const url = request.nextUrl.clone();
  const [pathname, search = ''] = targetPathname.split('?');
  url.pathname = pathname;
  url.search = search;
  const response = NextResponse.redirect(url);
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return response;
}

function privateResponse() {
  const response = NextResponse.next();
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const role = request.cookies.get('as_role')?.value;

  const prototypeAccess = pathname.startsWith('/amud') ? await hasPrototypeAccess(request) : false;
  const isCentrePortal = pathname === '/amud/centre' || pathname.startsWith('/amud/centre/');
  // API-backed centre pages: Laravel authorizes every call, the cookie only routes.
  const isPersonalPortal = /^\/amud\/(teacher|student)(\/|$)/.test(pathname);
  const centreAccess = (role === 'centre' || role === 'admin') && (isCentrePortal || isPersonalPortal);
  if ((isCentrePortal || isPersonalPortal) && !prototypeAccess && !centreAccess) {
    return redirectTo(request, '/auth-phone?intent=training_center');
  }
  const upcoming = isCentrePortal && !prototypeAccess ? upcomingCentrePage(pathname) : undefined;
  if (upcoming) return redirectTo(request, `${UPCOMING_CENTRE_BASE}/${upcoming.slug}`);
  const amudDestination = prototypeAccess || centreAccess ? null : realDestinationForAmud(pathname);
  if (amudDestination) return redirectTo(request, amudDestination);

  if (pathname in LEGACY_REDIRECTS) {
    return redirectTo(request, LEGACY_REDIRECTS[pathname]);
  }

  // Routes candidat : nécessite une session candidat.
  if (isCandidatePath(pathname)) {
    if (role !== 'candidate') {
      /*
       * Prototype maquette (NEXT_PUBLIC_USE_MOCKS=1, jamais en production) :
       * une première visite sans cookie du tout ouvre directement une session
       * candidat de démonstration, au lieu de renvoyer vers /auth-phone. Le
       * compte visé (id 101) est celui qu'un login démo réel produirait —
       * AuthContext sème le même localStorage au premier montage côté client.
       * Un rôle déjà présent (employer/admin/agent) garde le comportement
       * existant : ce n'est pas la première visite, donc pas de bascule.
       */
      if (!role && process.env.NEXT_PUBLIC_USE_MOCKS === '1') {
        const response = privateResponse();
        response.cookies.set('as_role', 'candidate', { path: '/' });
        response.cookies.set('as_uid', '101', { path: '/' });
        return response;
      }
      return redirectTo(request, '/auth-phone');
    }
  }

  // Routes recruteur : nécessite une session recruteur (rôle "employer").
  if (isRecruiterPath(pathname)) {
    if (role === 'candidate') {
      return redirectTo(request, '/dashboard');
    }
    if (role !== 'employer') {
      return redirectTo(request, '/auth-phone');
    }
  }

  // Routes agent commercial : nécessite une session agent.
  if (isAgentPath(pathname)) {
    if (role === 'candidate') {
      return redirectTo(request, '/dashboard');
    }
    if (role !== 'agent') {
      return redirectTo(request, '/auth-phone');
    }
  }

  /*
   * Routes administrateur. Ces pages existaient sans être protégées : absentes
   * du `matcher`, elles s'affichaient pour n'importe quel visiteur, l'API
   * renvoyant 401 derrière un écran déjà rendu.
   */
  if (isAdminPath(pathname)) {
    if (role === 'candidate') {
      return redirectTo(request, '/dashboard');
    }
    if (role !== 'admin') {
      return redirectTo(request, '/auth-phone');
    }
  }

  if (isCandidatePath(pathname) || isRecruiterPath(pathname) || isAgentPath(pathname) || isAdminPath(pathname) || pathname.startsWith('/amud/') || ['/auth-phone', '/auth-google', '/otp', '/splash', '/language', '/offline'].includes(pathname)) {
    return privateResponse();
  }
  return NextResponse.next();
}

export const config = {
  // Recopie statique de `CANDIDATE_PATHS` (lib/protectedRoutes.ts) + espaces staff :
  // Next exige un littéral ici. Un chemin ajouté à l'un doit l'être à l'autre.
  matcher: [
    '/simulateur-salaire/:path*',
    '/cours-allemand/:path*',
    '/dashboard/:path*',
    '/matching-preferences/:path*',
    '/documents/:path*',
    '/video/:path*',
    '/test-langue/:path*',
    '/reclamation/:path*',
    '/faq/:path*',
    '/profil/:path*',
    '/profile-creation/:path*',
    '/completer-profil/:path*',
    '/lecon-jour/:path*',
    '/taches/:path*',
    '/offres/:path*',
    '/quiz-metier/:path*',
    '/visibilite/:path*',
    '/salaire/:path*',
    '/parrainage/:path*',
    '/verification-identite/:path*',
    '/candidatures/:path*',
    '/favoris/:path*',
    '/notifications/:path*',
    '/compte/:path*',
    '/messages/:path*',
    '/recruiter/:path*',
    '/agent/:path*',
    '/admin/:path*',
    '/amud/:path*',
    '/auth-phone/:path*',
    '/auth-google/:path*',
    '/otp/:path*',
    '/splash/:path*',
    '/language/:path*',
    '/offline/:path*',
  ],
};
