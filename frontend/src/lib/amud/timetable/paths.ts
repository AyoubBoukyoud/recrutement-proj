export function isTimetablePath(path: string): boolean {
  return path === '/amud/centre/planning' || path === '/amud/centre/salles';
}

/** Centre pages backed by the Laravel API. In the browser demo they keep their prototype version. */
export const CONNECTED_CENTRE_PATHS = ['/amud/centre/dashboard', '/amud/centre/etudiants', '/amud/centre/groupes', '/amud/centre/formations', '/amud/centre/enseignants', '/amud/centre/paiements-etudiants', '/amud/centre/presences', '/amud/centre/remuneration', '/amud/centre/leads', '/amud/centre/statistiques', '/amud/centre/profil', '/amud/centre/parametres', '/amud/centre/site', '/amud/centre/site/themes', '/amud/centre/tarifs', '/amud/centre/mon-espace'];

/** Where unfinished centre modules are shown as "Bientôt disponible" without a presentation grant. */
export const UPCOMING_CENTRE_BASE = '/amud/centre/a-venir';

/** Centre modules that still run on fictional browser data. Longest paths first. */
export type UpcomingCentrePage = { slug: string; path: string; title: string; description: string };
export const UPCOMING_CENTRE_PAGES: readonly UpcomingCentrePage[] = [];

export function upcomingCentrePage(path: string): UpcomingCentrePage | undefined {
  return UPCOMING_CENTRE_PAGES.find((page) => path === page.path || path.startsWith(`${page.path}/`));
}

export function isConnectedPath(path: string, demo: boolean): boolean {
  return /^\/amud\/(teacher|student)(\/|$)/.test(path) || isTimetablePath(path) || path.startsWith(`${UPCOMING_CENTRE_BASE}/`) || (!demo && CONNECTED_CENTRE_PATHS.includes(path));
}
