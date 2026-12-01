'use client';

import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/amud/ui';
import { useToast } from '@/components/amud/Toast';
import { apiGet } from '@/lib/api';
import { operationsService as service, type AttendanceRecord, type AttendanceSheet, type CentreSettings, type Lead } from '@/lib/amud/services/operationsService';
import { academicMonth, formatMoney, studentName } from '@/lib/amud/services/trainingService';
import { timetableError } from '@/lib/amud/services/timetableService';
import { academicToday } from '@/lib/amud/timetable/calendar';
import { useTimetableResources, useTimetableScope, useTimetableSessions } from '@/lib/amud/timetable/useTimetable';
import { useStudents } from '@/lib/amud/training/useTraining';
import { CentreHeader, ConnectedCentre, Field, Panel, ReadOnlyHint, inputClass } from './shared';

type Kind = 'attendance' | 'leads' | 'payments' | 'statistics' | 'profile' | 'site' | 'settings';
const titles: Record<Kind, string> = { attendance: 'Présences', leads: 'Prospects', payments: 'Rémunération des enseignants', statistics: 'Statistiques', profile: 'Profil du centre', site: 'Site public', settings: 'Paramètres et accès' };
const states = { present: 'Présent', absent: 'Absent', late: 'En retard', excused: 'Excusé' };
const leadStates = { new: 'Nouveau', contacted: 'Contacté', enrolled: 'Inscrit', closed: 'Clôturé' };

export function OperationsWorkspace({ kind }: { kind: Kind }) {
  return <ConnectedCentre need={kind === 'payments' || kind === 'statistics' ? 'finance' : undefined}>{(center) => <div key={center.id} className="space-y-5">
    <CentreHeader section="Centre" title={titles[kind]} />
    {kind === 'attendance' ? <Attendance /> : kind === 'leads' ? <Leads /> : kind === 'payments' ? <TeacherPayments /> : kind === 'statistics' ? <Statistics /> : <Settings kind={kind} />}
  </div>}</ConnectedCentre>;
}

function useOperations() {
  const { token, center, scopeId } = useTimetableScope();
  const client = useQueryClient();
  return { token: token!, center: center!, key: ['timetable', scopeId, center!.id, 'operations'], refresh: () => Promise.all([
    client.invalidateQueries({ queryKey: ['timetable', scopeId, center!.id] }),
    client.invalidateQueries({ queryKey: ['timetable', scopeId, 'centers'] }),
  ]) };
}
function QueryState({ query, children }: { query: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }; children: ReactNode }) {
  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState description={timetableError(query.error)} onRetry={() => void query.refetch()} />;
  return <>{children}</>;
}
function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return <Panel><div className="overflow-x-auto"><table className="w-full text-left text-body-md"><thead><tr>{headers.map((h) => <th key={h} className="border-b border-amud-outline-variant p-3">{h}</th>)}</tr></thead><tbody>{rows.map((cells, i) => <tr key={i}>{cells.map((cell, j) => <td key={j} className="border-b border-amud-outline-variant p-3">{cell}</td>)}</tr>)}</tbody></table></div>{!rows.length && <EmptyState title="Aucune donnée" description="Aucun enregistrement pour cette sélection." />}</Panel>;
}

function Attendance() {
  const ops = useOperations();
  const [day, setDay] = useState(academicToday());
  const [sessionId, setSessionId] = useState(0);
  const sessions = useTimetableSessions(day, day);
  const resources = useTimetableResources();
  const query = useQuery({ queryKey: [...ops.key, 'attendance', sessionId], queryFn: () => service.attendance(ops.token, ops.center.id, sessionId), enabled: !!sessionId, retry: false });
  const name = (list: { id: number; name: string }[] | undefined, id: number) => list?.find((item) => item.id === id)?.name ?? String(id);
  return <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2"><Field label="Date du cours"><input type="date" max={academicToday()} value={day} onChange={(e) => { setDay(e.target.value); setSessionId(0); }} className={inputClass} /></Field>
    <Field label="Cours"><select className={inputClass} value={sessionId} onChange={(e) => setSessionId(Number(e.target.value))}><option value={0}>Choisir un cours</option>{sessions.data?.sessions.map((s) => <option key={s.id} value={s.id}>{s.start_time}–{s.end_time} · {name(resources.data?.groups, s.group_id)} · {name(resources.data?.teachers, s.teacher_id)}</option>)}</select></Field></div>
    <QueryState query={sessions}>{sessions.data?.sessions.length === 0 && <EmptyState title="Aucun cours ce jour" />}</QueryState>
    {!!sessionId && <QueryState query={query}>{query.data && <AttendanceForm key={`${sessionId}:${query.dataUpdatedAt}`} sheet={query.data} sessionId={sessionId} />}</QueryState>}
  </div>;
}
function AttendanceForm({ sheet, sessionId }: { sheet: AttendanceSheet; sessionId: number }) {
  const ops = useOperations();
  const notify = useToast();
  const [records, setRecords] = useState<AttendanceRecord[]>(() => sheet.students.map((s) => sheet.records.find((r) => r.student_id === s.id) ?? { student_id: s.id, status: 'present', note: '', version: 0 }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true); setError('');
    try { await service.saveAttendance(ops.token, ops.center.id, sessionId, records); notify('Feuille d’appel enregistrée.'); await ops.refresh(); }
    catch (e) { setError(timetableError(e)); } finally { setBusy(false); }
  }
  return <div className="space-y-3"><Table headers={['Étudiant', 'Présence', 'Note']} rows={sheet.students.map((s, i) => [studentName(s), <select key="status" aria-label={`Présence de ${studentName(s)}`} className={inputClass} value={records[i].status} onChange={(e) => setRecords(records.map((r, j) => i === j ? { ...r, status: e.target.value as AttendanceRecord['status'] } : r))}>{Object.entries(states).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>, <input key="note" aria-label={`Note pour ${studentName(s)}`} className={inputClass} maxLength={500} value={records[i].note ?? ''} onChange={(e) => setRecords(records.map((r, j) => i === j ? { ...r, note: e.target.value } : r))} />])} />
    {error && <p role="alert" className="text-amud-error">{error}</p>}
    <Button onClick={() => void save()} loading={busy} disabled={!records.length}>Enregistrer les présences</Button></div>;
}

function Leads() {
  const ops = useOperations();
  const notify = useToast();
  const query = useQuery({ queryKey: [...ops.key, 'leads'], queryFn: () => service.leads(ops.token, ops.center.id), retry: false });
  const [editing, setEditing] = useState<Lead | null>(null);
  const [draft, setDraft] = useState<Omit<Lead, 'id'>>({ name: '', phone: '', email: '', notes: '', status: 'new', version: 1 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function edit(lead: Lead | null) { setEditing(lead); setDraft(lead ?? { name: '', phone: '', email: '', notes: '', status: 'new', version: 1 }); setError(''); }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await service.saveLead(ops.token, ops.center.id, draft, editing?.id); edit(null); notify('Prospect enregistré.'); await ops.refresh(); }
    catch (e) { setError(timetableError(e)); } finally { setBusy(false); }
  }
  return <div className="space-y-4"><form onSubmit={(e) => void save(e)} className="grid gap-3 rounded-xl border border-amud-outline-variant p-4 sm:grid-cols-2">
    <Field label="Nom" required><input required maxLength={150} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} /></Field>
    <Field label="Téléphone"><input value={draft.phone ?? ''} maxLength={30} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className={inputClass} /></Field>
    <Field label="E-mail"><input type="email" value={draft.email ?? ''} maxLength={150} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className={inputClass} /></Field>
    <Field label="Statut"><select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as Lead['status'] })} className={inputClass}>{Object.entries(leadStates).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
    <Field label="Notes" className="sm:col-span-2"><textarea maxLength={2000} value={draft.notes ?? ''} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} className={inputClass} /></Field>
    {error && <p role="alert" className="text-amud-error">{error}</p>}<div className="flex gap-2"><Button type="submit" loading={busy}>{editing ? 'Enregistrer' : 'Ajouter le prospect'}</Button>{editing && <Button variant="secondary" onClick={() => edit(null)}>Annuler</Button>}</div>
  </form><QueryState query={query}><Table headers={['Nom', 'Contact', 'Statut', 'Action']} rows={(query.data?.leads ?? []).map((lead) => [lead.name, lead.phone || lead.email || '—', leadStates[lead.status], <Button key="edit" variant="secondary" onClick={() => edit(lead)}>Modifier</Button>])} /></QueryState></div>;
}

function TeacherPayments() {
  const ops = useOperations();
  const notify = useToast();
  const resources = useTimetableResources();
  const [month, setMonth] = useState(academicMonth());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cancelId, setCancelId] = useState<number | null>(null);
  const query = useQuery({ queryKey: [...ops.key, 'teacher-payments', month], queryFn: () => service.teacherPayments(ops.token, ops.center.id, month), retry: false });
  async function record(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const data = new FormData(form); setBusy(true); setError('');
    try { await service.recordTeacherPayment(ops.token, ops.center.id, { teacher_id: Number(data.get('teacher')), period: month, amount: Number(data.get('amount')), paid_on: String(data.get('paid_on')), reference: String(data.get('reference')), note: String(data.get('note')) }); form.reset(); notify('Paiement enregistré.'); await ops.refresh(); }
    catch (e) { setError(timetableError(e)); } finally { setBusy(false); }
  }
  async function cancel() {
    if (!cancelId) return; setBusy(true); setError('');
    try { await service.cancelTeacherPayment(ops.token, ops.center.id, cancelId); setCancelId(null); await ops.refresh(); }
    catch (e) { setError(timetableError(e)); } finally { setBusy(false); }
  }
  return <div className="space-y-4"><Field label="Mois concerné"><input type="month" required className={inputClass} value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} /></Field>
    <QueryState query={resources}><form onSubmit={(e) => void record(e)} className="grid gap-3 rounded-xl border border-amud-outline-variant p-4 sm:grid-cols-2">
      <Field label="Enseignant" required><select required name="teacher" className={inputClass}><option value="">Choisir</option>{resources.data?.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      <Field label="Montant payé (MAD)" required><input name="amount" type="number" required min="0.01" max="1000000" step="0.01" className={inputClass} /></Field>
      <Field label="Date du paiement" required><input name="paid_on" type="date" required defaultValue={academicToday()} max={academicToday()} className={inputClass} /></Field>
      <Field label="Référence du paiement" required><input name="reference" required maxLength={100} className={inputClass} /></Field>
      <Field label="Note"><input name="note" maxLength={500} className={inputClass} /></Field><div className="self-end"><Button type="submit" loading={busy}>Enregistrer le paiement</Button></div>
    </form></QueryState>
    {error && <p role="alert" className="text-amud-error">{error}</p>}
    {cancelId && <Panel><div className="space-y-3 p-4"><p>Annuler cet enregistrement ? Le paiement restera dans l’historique.</p><Button onClick={() => void cancel()} loading={busy}>Confirmer l’annulation</Button> <Button variant="secondary" onClick={() => setCancelId(null)}>Conserver</Button></div></Panel>}
    <QueryState query={query}><Table headers={['Enseignant', 'Date', 'Montant', 'Référence', 'Action']} rows={(query.data?.payments ?? []).map((p) => [resources.data?.teachers.find((t) => t.id === p.teacher_id)?.name ?? '—', p.paid_on, formatMoney(Number(p.amount)), p.reference, <Button key="cancel" variant="secondary" onClick={() => setCancelId(p.id)}>Annuler</Button>])} /></QueryState>
  </div>;
}

function Statistics() {
  const ops = useOperations();
  const [month, setMonth] = useState(academicMonth());
  const query = useQuery({ queryKey: [...ops.key, 'statistics', month], queryFn: () => service.statistics(ops.token, ops.center.id, month), retry: false });
  const d = query.data;
  return <div className="space-y-4"><Field label="Mois"><input type="month" className={inputClass} value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} /></Field><QueryState query={query}>{d && <Table headers={['Indicateur', 'Valeur']} rows={[
    ['Étudiants actifs actuellement', d.students], ['Cours du mois', d.sessions], ['Présences renseignées', d.attendance_recorded], ['Taux de présence (feuilles renseignées)', d.attendance_recorded ? `${Math.round(d.attendance_present / d.attendance_recorded * 100)} %` : '—'], ['Encaissements étudiants du mois', formatMoney(d.student_revenue)], ['Versements enseignants du mois', formatMoney(d.teacher_paid)], ['Prospects au total', d.leads], ['Prospects inscrits au total', d.enrolled_leads],
  ]} />}</QueryState></div>;
}

function Settings({ kind }: { kind: 'profile' | 'site' | 'settings' }) {
  const ops = useOperations();
  const query = useQuery({ queryKey: [...ops.key, 'settings'], queryFn: () => service.settings(ops.token, ops.center.id), retry: false });
  return <QueryState query={query}>{query.data && <SettingsForm key={query.data.version} initial={query.data} kind={kind} />}</QueryState>;
}
function SettingsForm({ initial, kind }: { initial: CentreSettings; kind: 'profile' | 'site' | 'settings' }) {
  const ops = useOperations();
  const notify = useToast();
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canEdit = ['ADMINISTRATOR', 'CENTER_OWNER', 'CENTER_ADMIN'].includes(ops.center.role ?? '');
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await service.saveSettings(ops.token, ops.center.id, draft); notify('Centre enregistré.'); await ops.refresh(); }
    catch (e) { setError(timetableError(e)); } finally { setBusy(false); }
  }
  return <div className="space-y-4"><ReadOnlyHint show={!canEdit} />{kind === 'settings' ? <MemberLinks /> : <form onSubmit={(e) => void save(e)} className="grid gap-3 sm:grid-cols-2">
    {(kind === 'profile' ? ['name', 'phone', 'email', 'address', 'city', 'contact_person'] as const : ['description'] as const).map((field) => <Field key={field} label={{ name: 'Nom', phone: 'Téléphone', email: 'E-mail', address: 'Adresse', city: 'Ville', contact_person: 'Responsable', description: 'Présentation publique' }[field]}><input disabled={!canEdit} required={field === 'name'} type={field === 'email' ? 'email' : 'text'} maxLength={field === 'description' ? 5000 : field === 'address' ? 500 : field === 'phone' ? 30 : field === 'city' ? 100 : 150} className={inputClass} value={draft[field] ?? ''} onChange={(e) => setDraft({ ...draft, [field]: e.target.value })} /></Field>)}
    {kind === 'site' && <><Field label="Thème"><select disabled={!canEdit} className={inputClass} value={draft.theme} onChange={(e) => setDraft({ ...draft, theme: e.target.value as CentreSettings['theme'] })}><option value="modern">Moderne</option><option value="classic">Classique</option><option value="minimal">Minimal</option></select></Field><label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" disabled={!canEdit} checked={draft.published} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} />Publier la présentation et les coordonnées du centre</label>{initial.published && <Link href={`/centres-formation/${ops.center.id}`} className="text-amud-primary underline">Voir le site public</Link>}</>}
    {error && <p role="alert" className="text-amud-error">{error}</p>}{canEdit && <div><Button type="submit" loading={busy}>Enregistrer</Button></div>}
  </form>}</div>;
}
function MemberLinks() {
  const ops = useOperations();
  const notify = useToast();
  const resources = useTimetableResources();
  const students = useStudents();
  const query = useQuery({ queryKey: [...ops.key, 'members'], queryFn: () => service.members(ops.token, ops.center.id), retry: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function link(userId: number, role: string, value: number) {
    setBusy(true); setError('');
    try { await service.linkMember(ops.token, ops.center.id, { user_id: userId, teacher_id: role === 'TEACHER' ? value || null : null, student_id: role === 'STUDENT' ? value || null : null }); notify('Compte lié.'); await ops.refresh(); }
    catch (e) { setError(timetableError(e)); } finally { setBusy(false); }
  }
  return <div className="space-y-3"><p className="text-body-md">Les accès sont accordés par un administrateur de la plateforme. Liez ici chaque compte enseignant ou étudiant à son dossier pour ouvrir son espace personnel.</p>{ops.center.role === 'ADMINISTRATOR' && <MemberAccessForm />}{error && <p role="alert" className="text-amud-error">{error}</p>}<QueryState query={resources}><QueryState query={students}><QueryState query={query}><Table headers={['Compte', 'Rôle', 'Dossier personnel']} rows={(query.data?.members ?? []).map((m) => [m.name || m.phone || m.email, m.role, ['TEACHER', 'STUDENT'].includes(m.role) ? <select key="link" disabled={busy} aria-label={`Dossier de ${m.name || m.phone}`} className={inputClass} value={m.teacher_id || m.student_id || 0} onChange={(e) => void link(m.user_id, m.role, Number(e.target.value))}><option value={0}>Non lié</option>{(m.role === 'TEACHER' ? resources.data?.teachers ?? [] : (students.data ?? []).map((s) => ({ id: s.id, name: studentName(s) }))).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select> : '—'])} /></QueryState></QueryState></QueryState></div>;
}

function MemberAccessForm() {
  const ops = useOperations();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [role, setRole] = useState('TEACHER');
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const query = useQuery({ queryKey: ['training-user-search', term], queryFn: () => apiGet<{ data: { id: number; name: string | null; phone: string | null }[] }>(`/admin/users?role=Training%20Center&search=${encodeURIComponent(term)}`, ops.token), retry: false });
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await service.grantMember(ops.token, ops.center.id, Number(userId), role || null); await ops.refresh(); }
    catch (e) { setError(timetableError(e)); } finally { setBusy(false); }
  }
  const roles: Record<string, string> = { CENTER_OWNER: 'Direction', CENTER_ADMIN: 'Administration', COORDINATOR: 'Coordination', TEACHER: 'Enseignant', ACCOUNTANT: 'Comptabilité', STUDENT: 'Étudiant' };
  return <Panel><div className="space-y-3 p-4"><h2 className="text-title-lg">Accorder ou modifier un accès</h2><p>Le compte doit déjà avoir le rôle « Centre de formation » dans la gestion des utilisateurs.</p>
    <Field label="Rechercher un compte"><input className={inputClass} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom ou téléphone" /></Field><Button variant="secondary" onClick={() => setTerm(search)}>Rechercher</Button>
    <QueryState query={query}><form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => void save(e)}><Field label="Compte" required><select required className={inputClass} value={userId} onChange={(e) => setUserId(e.target.value)}><option value="">Choisir un compte</option>{query.data?.data.map((u) => <option key={u.id} value={u.id}>{u.name || 'Sans nom'} · {u.phone}</option>)}</select></Field><Field label="Accès au centre"><select value={role} onChange={(e) => setRole(e.target.value)} className={inputClass}>{Object.entries(roles).map(([v, label]) => <option key={v} value={v}>{label}</option>)}<option value="">Retirer l’accès</option></select></Field>{error && <p role="alert" className="text-amud-error">{error}</p>}<div><Button type="submit" loading={busy} disabled={!userId}>Enregistrer l’accès</Button></div></form></QueryState>
  </div></Panel>;
}
