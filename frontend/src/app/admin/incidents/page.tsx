'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { apiGet } from '@/lib/api';
import { Button, ErrorState, LoadingState } from '@/components/amud/ui';

type Incident = { id: number; event_id: string; platform: string; surface: string; error_name: string; build: string | null; created_at: string };
export default function Page() {
  const { token } = useAuth();
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ['client-incidents', page], queryFn: () => apiGet<{ data: Incident[]; last_page: number }>(`/admin/client-incidents?page=${page}`, token!), enabled: !!token, refetchInterval: 30_000, retry: false });
  return <div className="space-y-4"><h1 className="text-headline-md font-bold">Incidents des applications</h1><p>Erreurs d’affichage signalées par le site et l’application. Aucun contenu de formulaire ni message d’erreur privé n’est collecté. Conservation : 30 jours.</p>
    {query.isLoading && <LoadingState />}{query.isError && <ErrorState onRetry={() => void query.refetch()} />}
    <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['Date', 'Application', 'Écran', 'Erreur', 'Version', 'Référence'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{query.data?.data.map((i) => <tr key={i.id}>{[i.created_at, i.platform, i.surface, i.error_name, i.build || '—', i.event_id].map((v, n) => <td key={n} className="border-t border-amud-outline-variant p-3">{v}</td>)}</tr>)}</tbody></table></div>
    {query.data?.data.length === 0 && <p>Aucun incident enregistré.</p>}<div className="flex gap-3"><Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</Button><Button variant="secondary" disabled={!query.data || page >= query.data.last_page} onClick={() => setPage(page + 1)}>Suivant</Button></div>
  </div>;
}
