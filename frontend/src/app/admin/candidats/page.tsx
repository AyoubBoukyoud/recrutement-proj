'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { api } from '@/lib/opsApi';
import type { Page } from '@/lib/candidateMarketplace';
import { ConfirmDialog, Modal, ModalActions } from '@/components/amud/ui';
import { FormGrid, PhoneField, TextField } from '@/components/amud/form';
import { useToast } from '@/components/amud/Toast';
import { Pagination } from '@/components/Pagination';
import { initials } from '@/lib/initials';
import { CompletionMeter } from '@/components/amud/ProfileCompletion';

/*
 * Liste des candidats — porte le style de la maquette `/amud/admin/candidats`
 * (KPI, barre de recherche/filtres, tableau avec avatar+statut, menu d'action
 * par ligne) sur le vrai backend (`GET/PATCH /admin/candidates*`), déjà
 * construit et testé mais jusqu'ici sans aucune page qui l'appelle — voir
 * docs/WEBSITE_FULL_FUNCTIONALITY_AUDIT_2026-09-05.md, section « Admin
 * console ». Les KPI viennent de `/admin/metrics` (déjà utilisé par
 * `admin/page.tsx`) plutôt que de la page courante, forcément partielle une
 * fois paginée.
 */
type CandidateRow = {
  id: number;
  name: string | null;
  /** Absent pour un compte créé avec Google. */
  phone: string | null;
  email: string | null;
  city: string | null;
  account_status: 'active' | 'inactive' | 'blocked';
  availability_status: string | null;
  submitted_at: string | null;
  verified_at: string | null;
  completion_percent: number;
  missing_required: string[];
  photo_url: string | null;
  documents_awaiting_approval: number;
  top_skills: string[];
  shortlists_count: number;
};

type Metrics = { candidates: { total: number; submitted: number; verified: number; new_this_week: number } };

const ACCOUNT_STATUS_LABEL: Record<CandidateRow['account_status'], string> = {
  active: 'Actif',
  inactive: 'Inactif',
  blocked: 'Bloqué',
};

const ACCOUNT_STATUS_CLASS: Record<CandidateRow['account_status'], string> = {
  active: 'bg-amud-primary-fixed text-amud-on-primary-fixed',
  inactive: 'bg-amud-surface-container-highest text-amud-on-surface-variant',
  blocked: 'bg-amud-error-container text-amud-on-error-container',
};

function errorMessage(error: unknown, fallback: string) {
  if (isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message ?? fallback;
  }
  return fallback;
}

const EMPTY_CANDIDATE_FORM = {
  name: '',
  phone: '',
  email: '',
  first_name: '',
  last_name: '',
  profession: '',
  city: '',
};

export default function AdminCandidatsPage() {
  return (
    <Suspense fallback={<p className="text-body-md text-amud-on-surface-variant">Chargement…</p>}>
      <AdminCandidatsPageInner />
    </Suspense>
  );
}

/** `useSearchParams()` (le filtre `?status=` depuis le tableau de bord) force ce composant sous `<Suspense>` — voir la note de build Next.js. */
function AdminCandidatsPageInner() {
  const notify = useToast();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(() => searchParams.get('status') ?? '');
  const [accountStatus, setAccountStatus] = useState('');
  const [profileComplete, setProfileComplete] = useState(() => searchParams.get('profile_complete') ?? '');
  const [page, setPage] = useState(1);
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_CANDIDATE_FORM);

  const metrics = useQuery({
    queryKey: ['admin-metrics'],
    queryFn: () => api.get('/admin/metrics').then((r) => r.data as Metrics),
  });

  const candidates = useQuery({
    queryKey: ['admin-candidates', search, status, accountStatus, profileComplete, page],
    queryFn: () =>
      api
        .get('/admin/candidates', {
          params: {
            q: search || undefined,
            status: status || undefined,
            account_status: accountStatus || undefined,
            profile_complete: profileComplete || undefined,
            page,
          },
        })
        .then((r) => r.data as Page<CandidateRow>),
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-candidates'] });

  const setAccountStatusMutation = useMutation({
    mutationFn: ({ id, next }: { id: number; next: CandidateRow['account_status'] }) =>
      api.patch(`/admin/candidates/${id}/status`, { status: next }),
    onSuccess: (_data, variables) => {
      setOpenMenu(null);
      notify(`Statut mis à jour : ${ACCOUNT_STATUS_LABEL[variables.next]}.`);
      refresh();
    },
    onError: (error) => notify(errorMessage(error, 'Action impossible.'), 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/candidates/${id}`),
    onSuccess: () => {
      setConfirmDeleteId(null);
      notify('Profil supprimé.', 'info');
      refresh();
    },
    onError: (error) => notify(errorMessage(error, 'Suppression impossible.'), 'error'),
  });

  const create = useMutation({
    mutationFn: () =>
      api.post('/admin/candidates', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        first_name: form.first_name.trim() || undefined,
        last_name: form.last_name.trim() || undefined,
        profession: form.profession.trim() || undefined,
        city: form.city.trim() || undefined,
      }),
    onSuccess: () => {
      notify('Candidat créé.');
      setCreating(false);
      setForm(EMPTY_CANDIDATE_FORM);
      refresh();
    },
    onError: (error) => notify(errorMessage(error, "La création a échoué."), 'error'),
  });

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  }

  const rows = candidates.data?.data ?? [];
  const m = metrics.data?.candidates;

  return (
    <div>
      <div className="mb-lg flex flex-col items-start justify-between gap-md sm:flex-row sm:items-center">
        <div>
          <h2 className="text-headline-lg text-amud-on-surface">Candidats</h2>
          <p className="mt-1 text-body-md text-amud-on-surface-variant">Dossiers, vérification et accès des candidats inscrits.</p>
        </div>
        <button
          onClick={() => setCreating(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amud-primary px-lg py-2 text-label-md font-medium text-white shadow-sm transition-colors hover:bg-amud-primary-dark"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Ajouter un candidat
        </button>
      </div>

      <div className="mb-lg grid grid-cols-2 gap-md md:grid-cols-4">
        {[
          { label: 'Total candidats', value: m?.total },
          { label: 'Dossiers soumis', value: m?.submitted },
          { label: 'Dossiers vérifiés', value: m?.verified },
          { label: 'Nouveaux cette semaine', value: m?.new_this_week },
        ].map((k) => (
          <div key={k.label} className="relative flex flex-col items-start justify-center overflow-hidden rounded-xl border border-amud-outline-variant bg-amud-surface-container-lowest p-md shadow-[0_4px_12px_rgba(0,0,0,0.02)]">
            <div className="absolute bottom-0 left-0 top-0 w-1 bg-amud-primary" />
            <span className="mb-1 text-label-sm uppercase tracking-wider text-amud-on-surface-variant">{k.label}</span>
            <span className="text-headline-lg text-amud-on-surface">{k.value ?? '—'}</span>
          </div>
        ))}
      </div>

      <form onSubmit={submitSearch} className="mb-md flex flex-col items-center gap-md rounded-xl border border-amud-outline-variant bg-amud-surface-container-lowest p-md shadow-[0_4px_12px_rgba(0,0,0,0.02)] md:flex-row">
        <div className="relative w-full flex-1">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-amud-on-surface-variant">search</span>
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full rounded-lg border border-amud-outline-variant bg-amud-surface py-2 pl-10 pr-4 text-body-md text-amud-on-surface outline-none focus:ring-2 focus:ring-amud-primary"
            placeholder="Rechercher par nom, téléphone, e-mail, ville…"
            type="text"
          />
        </div>
        <div className="relative flex w-full flex-wrap gap-2 md:w-auto md:flex-nowrap">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-amud-outline-variant bg-amud-surface px-4 py-2 text-label-md text-amud-on-surface focus:outline-none focus:ring-2 focus:ring-amud-primary"
          >
            <option value="">Dossier : tous</option>
            <option value="draft">Brouillon</option>
            <option value="submitted">Soumis</option>
            <option value="verified">Vérifié</option>
          </select>
          <select
            value={accountStatus}
            onChange={(e) => {
              setAccountStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-amud-outline-variant bg-amud-surface px-4 py-2 text-label-md text-amud-on-surface focus:outline-none focus:ring-2 focus:ring-amud-primary"
          >
            <option value="">Compte : tous</option>
            <option value="active">Actif</option>
            <option value="inactive">Inactif</option>
            <option value="blocked">Bloqué</option>
          </select>
          <select
            value={profileComplete}
            onChange={(e) => {
              setProfileComplete(e.target.value);
              setPage(1);
            }}
            aria-label="Étapes obligatoires du profil"
            className="rounded-lg border border-amud-outline-variant bg-amud-surface px-4 py-2 text-label-md text-amud-on-surface focus:outline-none focus:ring-2 focus:ring-amud-primary"
          >
            <option value="">Profil : tous</option>
            <option value="1">Étapes obligatoires faites</option>
            <option value="0">Étapes obligatoires manquantes</option>
          </select>
          <button type="submit" className="rounded-lg border border-amud-outline-variant px-4 py-2 text-label-md font-medium text-amud-on-surface hover:bg-amud-surface-container-low">
            Filtrer
          </button>
        </div>
      </form>

      <div className="relative overflow-x-auto rounded-xl border border-amud-outline-variant bg-amud-surface-container-lowest shadow-[0_4px_12px_rgba(0,0,0,0.02)]">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-amud-outline-variant bg-amud-surface-container-low/50">
              <th className="px-6 py-4 text-label-sm uppercase tracking-wider text-amud-on-surface-variant">Candidat</th>
              <th className="hidden px-6 py-4 text-label-sm uppercase tracking-wider text-amud-on-surface-variant md:table-cell">Ville</th>
              <th className="hidden px-6 py-4 text-center text-label-sm uppercase tracking-wider text-amud-on-surface-variant sm:table-cell">Profil</th>
              <th className="px-6 py-4 text-label-sm uppercase tracking-wider text-amud-on-surface-variant">Compte</th>
              <th className="hidden px-6 py-4 text-center text-label-sm uppercase tracking-wider text-amud-on-surface-variant lg:table-cell">Documents à revoir</th>
              <th className="px-6 py-4 text-right text-label-sm uppercase tracking-wider text-amud-on-surface-variant">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-amud-outline-variant">
            {candidates.isLoading ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-left md:text-center text-body-md text-amud-on-surface-variant">
                  <div className="max-w-[calc(100vw-5rem)] md:max-w-none">
                    Chargement…
                  </div>
                </td>
              </tr>
            ) : null}
            {!candidates.isLoading && rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-left md:text-center text-body-md text-amud-on-surface-variant">
                  <div className="max-w-[calc(100vw-5rem)] md:max-w-none">
                    Aucun candidat ne correspond à ces filtres.
                  </div>
                </td>
              </tr>
            ) : null}
            {rows.map((c) => {
              const name = c.name?.trim() || c.phone || c.email || `Candidat #${c.id}`;
              const contact = [c.phone, c.email].filter((value) => value && value !== name).join(' · ');
              return (
                <tr key={c.id} className="transition-colors hover:bg-amud-surface-container-lowest/50">
                  <td className="px-6 py-4">
                    <Link href={`/admin/candidats/${c.id}`} className="group flex items-center gap-3">
                      {c.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived private URL
                        <img src={c.photo_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amud-primary-container text-sm font-bold text-white">
                          {initials(name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-amud-on-surface transition-colors group-hover:text-amud-primary">{name}</p>
                        <p className="truncate text-label-sm text-amud-on-surface-variant">{contact || '—'}</p>
                      </div>
                    </Link>
                  </td>
                  <td className="hidden px-6 py-4 text-body-md text-amud-on-surface-variant md:table-cell">{c.city ?? '—'}</td>
                  <td className="hidden px-6 py-4 sm:table-cell">
                    <CompletionMeter percent={c.completion_percent} className="justify-center" />
                    {c.missing_required.length > 0 ? (
                      <p className="mt-1 text-center text-label-sm font-normal text-amud-on-surface-variant">
                        {c.missing_required.length} obligatoire{c.missing_required.length > 1 ? 's' : ''} manquante{c.missing_required.length > 1 ? 's' : ''}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${ACCOUNT_STATUS_CLASS[c.account_status]}`}>
                      {ACCOUNT_STATUS_LABEL[c.account_status]}
                    </span>
                  </td>
                  <td className="hidden px-6 py-4 text-center lg:table-cell">
                    {c.documents_awaiting_approval > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amud-tertiary-fixed px-2.5 py-0.5 text-xs font-medium text-amud-on-tertiary-fixed">
                        {c.documents_awaiting_approval}
                      </span>
                    ) : (
                      <span className="text-amud-on-surface-variant">—</span>
                    )}
                  </td>
                  <td className="relative px-6 py-4 text-right">
                    <button onClick={() => setOpenMenu(openMenu === c.id ? null : c.id)} className="p-1 text-amud-on-surface-variant transition-colors hover:text-amud-primary">
                      <span className="material-symbols-outlined">more_vert</span>
                    </button>
                    {openMenu === c.id ? (
                      <div className="absolute right-6 top-12 z-10 w-48 rounded-lg border border-amud-outline-variant bg-amud-surface py-1 text-left shadow-lg animate-amud-fade-in">
                        <Link href={`/admin/candidats/${c.id}`} onClick={() => setOpenMenu(null)} className="block w-full px-4 py-2 text-left text-label-md text-amud-on-surface hover:bg-amud-surface-container-low">
                          Voir la fiche
                        </Link>
                        {c.account_status !== 'active' ? (
                          <button onClick={() => setAccountStatusMutation.mutate({ id: c.id, next: 'active' })} className="block w-full px-4 py-2 text-left text-label-md text-amud-on-surface hover:bg-amud-surface-container-low">
                            Activer
                          </button>
                        ) : null}
                        {c.account_status !== 'inactive' ? (
                          <button onClick={() => setAccountStatusMutation.mutate({ id: c.id, next: 'inactive' })} className="block w-full px-4 py-2 text-left text-label-md text-amud-on-surface hover:bg-amud-surface-container-low">
                            Désactiver
                          </button>
                        ) : null}
                        {c.account_status !== 'blocked' ? (
                          <button onClick={() => setAccountStatusMutation.mutate({ id: c.id, next: 'blocked' })} className="block w-full px-4 py-2 text-left text-label-md text-amud-error hover:bg-amud-surface-container-low">
                            Bloquer
                          </button>
                        ) : null}
                        <button
                          onClick={() => {
                            setConfirmDeleteId(c.id);
                            setOpenMenu(null);
                          }}
                          className="block w-full px-4 py-2 text-left text-label-md text-amud-error hover:bg-amud-surface-container-low"
                        >
                          Supprimer
                        </button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-md">
        <Pagination page={page} data={candidates.data} onPage={setPage} noun="candidat" />
      </div>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => confirmDeleteId !== null && remove.mutate(confirmDeleteId)}
        title="Supprimer ce dossier ?"
        description="Le dossier candidat (documents, formations, langues) sera retiré. Le compte de connexion reste actif."
        confirmLabel="Supprimer"
      />

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Ajouter un candidat"
        subtitle="Réserve le numéro et crée le dossier — la connexion se fait ensuite par code, comme pour tout le monde."
        footer={
          <ModalActions
            onCancel={() => setCreating(false)}
            submitLabel={create.isPending ? 'Création…' : 'Créer le candidat'}
            form="create-candidate-form"
            disabled={create.isPending || !form.name.trim() || !form.phone.trim()}
          />
        }
      >
        <FormGrid
          id="create-candidate-form"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <TextField
            label="Nom complet"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Amine Alami"
          />
          <PhoneField
            label="Téléphone"
            required
            className="sm:col-span-2"
            value={form.phone}
            onChange={(phone) => setForm((current) => ({ ...current, phone }))}
          />
          <TextField
            label="E-mail"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <TextField
            label="Ville"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
          />
          <TextField
            label="Prénom (dossier)"
            value={form.first_name}
            onChange={(e) => setForm({ ...form, first_name: e.target.value })}
          />
          <TextField
            label="Nom (dossier)"
            value={form.last_name}
            onChange={(e) => setForm({ ...form, last_name: e.target.value })}
          />
          <TextField
            label="Métier"
            className="sm:col-span-2"
            value={form.profession}
            onChange={(e) => setForm({ ...form, profession: e.target.value })}
            placeholder="Soudeur, infirmier, chauffeur…"
          />
        </FormGrid>
      </Modal>
    </div>
  );
}
