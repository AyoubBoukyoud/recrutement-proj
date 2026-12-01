'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useTimetableResources, useTimetableScope } from '@/lib/amud/timetable/useTimetable';
import { operationsService } from '@/lib/amud/services/operationsService';
import { formatMoney } from '@/lib/amud/services/trainingService';
import { timetableError } from '@/lib/amud/services/timetableService';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/amud/ui';
import { CentreHeader, ConnectedCentre, Panel } from './shared';
import { OperationsWorkspace } from './OperationsWorkspaces';
import { useState } from 'react';

export function SelfServiceWorkspace() {
  return <ConnectedCentre>{() => <PersonalData />}</ConnectedCentre>;
}
function PersonalData() {
  const { token, center, scopeId } = useTimetableScope();
  const [attendance, setAttendance] = useState(false);
  const resources = useTimetableResources();
  const query = useQuery({ queryKey: ['timetable', scopeId, center?.id, 'me'], queryFn: () => operationsService.me(token!, center!.id), enabled: !!token && !!center, retry: false });
  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState title="Espace personnel indisponible" description={timetableError(query.error)} onRetry={() => void query.refetch()} />;
  const data = query.data;
  if (!data) return null;
  const teacher = data.role === 'TEACHER';
  const name = (kind: 'groups' | 'modules' | 'rooms', id: number) => resources.data?.[kind].find((r) => r.id === id)?.name ?? '—';
  return <div className="space-y-5"><CentreHeader section={teacher ? 'Enseignant' : 'Étudiant'} title="Mon espace personnel" subtitle="Cours du mois en cours et du mois suivant, paiements et présences de votre dossier." />
    <div className="flex flex-wrap gap-3"><Link href="/amud/centre/dashboard" className="text-amud-primary underline">Espace centre</Link>{teacher && <Button variant="secondary" onClick={() => setAttendance(!attendance)}>{attendance ? 'Revenir à mon planning' : 'Faire l’appel'}</Button>}</div>
    {attendance ? <OperationsWorkspace kind="attendance" /> : <>
      <Panel><div className="space-y-3 p-4"><h2 className="text-title-lg">Mes cours</h2>{!data.sessions.length && <EmptyState title="Aucun cours programmé" />}{data.sessions.map((s) => <div key={s.id} className="rounded-lg border border-amud-outline-variant p-3"><p className="font-semibold">{s.date} · {s.start_time}–{s.end_time}</p><p>{name('modules', s.module_id)} · {name('groups', s.group_id)} · {name('rooms', s.room_id)}</p></div>)}</div></Panel>
      <Panel><div className="space-y-3 p-4"><h2 className="text-title-lg">{teacher ? 'Mes rémunérations enregistrées' : 'Mes paiements enregistrés'}</h2>{!data.payments.length && <EmptyState title="Aucun paiement enregistré" />}{data.payments.map((p) => <p key={p.id}>{p.paid_on} · {p.period} · {formatMoney(Number(p.amount))}{p.reference ? ` · ${p.reference}` : ''}</p>)}</div></Panel>
      {!teacher && <Panel><div className="space-y-3 p-4"><h2 className="text-title-lg">Mes présences</h2>{!data.attendance.length && <EmptyState title="Aucune présence renseignée" />}{data.attendance.map((r) => <p key={`${r.session_id}:${r.student_id}`}>{data.sessions.find((s) => s.id === r.session_id)?.date} · {{ present: 'Présent', absent: 'Absent', late: 'En retard', excused: 'Excusé' }[r.status]}</p>)}</div></Panel>}
    </>}
  </div>;
}
