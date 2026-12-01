import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { LocalizedText as Text } from '../components/LocalizedText';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { candidateHubCopy } from '../lib/candidateHubCopy';
import { useAuth } from '../context/AuthContext';
import { ScreenContainer, ScreenHeader, Card, Button, Field, Loading, MutationNotice } from '../components/ui';
import { useTheme, spacing } from '../theme';

type Page<T> = { data: T[]; current_page: number; last_page: number };
type Offer = { id: number; title: string; city: string; description?: string; requirements?: string; required_cefr_level?: string };
type Application = { id: number; status: string; offer: Offer | null };
type Conversation = { id: number; offer_title: string | null; other_user: { name: string | null } | null; unread_count: number; last_message: { body: string } | null };
type Message = { id: number; body: string; sender_name: string; is_mine: boolean };
type Interview = { id: number; offer_title: string | null; date: string; start_time: string; end_time: string; location: string | null; status: string };
type Notification = { id: number; title: string; body: string | null; read_at: string | null };
type Tab = 'offers' | 'applications' | 'messages' | 'interviews' | 'notifications';

function Body({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={{ color: theme.ink, fontSize: 15, lineHeight: 23 }}>{children}</Text>;
}

/** These actions need a live acknowledgement: applications and messages never pretend to have been sent offline. */
export default function OpportunitiesScreen() {
  useTranslation();
  const copy = candidateHubCopy();
  const theme = useTheme();
  const [tab, setTab] = useState<Tab>('offers');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [offerId, setOfferId] = useState<number | null>(null);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [applicationId, setApplicationId] = useState<number | null>(null);
  const [body, setBody] = useState('');
  const [withdrawId, setWithdrawId] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const { user } = useAuth();
  async function mutate(action: () => Promise<unknown>, message: string) {
    if (busy) return; setBusy(true); setError(null); setSuccess('');
    try { await action(); setSuccess(message); await client.invalidateQueries({ queryKey: ['opportunities', user?.id] }); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  function switchTab(value: Tab) { setTab(value); setOfferId(null); setConversationId(null); setApplicationId(null); setWithdrawId(null); setBody(''); setError(null); setSuccess(''); }
  async function openExam() {
    const website = process.env.EXPO_PUBLIC_WEB_URL;
    if (!website) { setError(new Error(copy.unavailable)); return; }
    await mutate(() => Linking.openURL(`${website.replace(/\/$/, '')}/test-langue`), '');
  }
  return <ScreenContainer scroll><View style={{ gap: spacing.md }}><ScreenHeader title={copy.title} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false}><View style={{ flexDirection: 'row', gap: spacing.sm }}>{(['offers', 'applications', 'messages', 'interviews', 'notifications'] as Tab[]).map((value) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => switchTab(value)} style={{ padding: 12, borderRadius: 10, backgroundColor: tab === value ? theme.accent : theme.card }}><Text style={{ color: tab === value ? theme.card : theme.ink }}>{copy[value]}</Text></Pressable>)}</View></ScrollView>
    {!!error && <MutationNotice error={error} fallback={error instanceof Error ? error.message : copy.error} />}{!!success && <Body>{success}</Body>}
    {tab === 'offers' && (offerId ? <OfferDetails id={offerId} back={() => setOfferId(null)} apply={() => void mutate(() => api.post(`/offers/${offerId}/apply`), copy.applied)} busy={busy} /> : <>
      <Field label={copy.search} value={search} onChangeText={setSearch} onSubmitEditing={() => setTerm(search)} maxLength={150} /><Button title={copy.search} variant="ghost" onPress={() => setTerm(search)} />
      <PagedList<Offer> key={term} path={`/offers?q=${encodeURIComponent(term)}`} render={(o) => <><Body>{o.title} · {o.city}</Body><Button title={copy.details} onPress={() => setOfferId(o.id)} /></>} />
    </>)}
    {tab === 'applications' && <><PagedList<Application> path="/candidate/applications" render={(a) => <><Body>{a.offer?.title ?? '—'} · {a.status}</Body><Button title={copy.contact} variant="ghost" onPress={() => { setApplicationId(a.id); setBody(''); }} />{!['accepted', 'rejected', 'withdrawn'].includes(a.status) && <Button title={copy.withdraw} variant="ghost" onPress={() => setWithdrawId(a.id)} />}</>} />
      {!!withdrawId && <Card><Body>{copy.withdraw}?</Body><Button title={copy.confirm} loading={busy} onPress={() => void mutate(async () => { await api.delete(`/candidate/applications/${withdrawId}`); setWithdrawId(null); }, copy.withdrawn)} /><Button title={copy.cancel} variant="ghost" onPress={() => setWithdrawId(null)} /></Card>}
      {!!applicationId && <Card><Field label={copy.write} value={body} onChangeText={setBody} maxLength={5000} multiline /><Button title={copy.send} disabled={!body.trim()} loading={busy} onPress={() => void mutate(async () => { const { data } = await api.post('/messages', { application_id: applicationId, body }); setConversationId(data.conversation.id); setApplicationId(null); setBody(''); setTab('messages'); }, copy.sent)} /><Button title={copy.cancel} variant="ghost" onPress={() => setApplicationId(null)} /></Card>}
    </>}
    {tab === 'messages' && (conversationId ? <Thread id={conversationId} back={() => setConversationId(null)} /> : <PagedList<Conversation> path="/messages" render={(c) => <><Body>{c.offer_title ?? '—'} · {c.other_user?.name ?? copy.received}{c.unread_count ? ` (${c.unread_count})` : ''}</Body><Body>{c.last_message?.body ?? ''}</Body><Button title={copy.open} onPress={() => setConversationId(c.id)} /></>} />)}
    {tab === 'interviews' && <PagedList<Interview> path="/candidate/interviews" render={(i) => <><Body>{i.offer_title ?? '—'}</Body><Body>{i.date} · {i.start_time}–{i.end_time}</Body><Body>{i.location ?? '—'} · {i.status}</Body></>} />}
    {tab === 'notifications' && <PagedList<Notification> path="/candidate/notifications" render={(n) => <><Body>{n.title}</Body><Body>{n.body}</Body>{!n.read_at && <Button title={copy.markRead} variant="ghost" loading={busy} onPress={() => void mutate(() => api.patch(`/candidate/notifications/${n.id}/read`), copy.saved)} />}</>} />}
    <Card><Body>{copy.examHelp}</Body><Button title={copy.exam} variant="ghost" onPress={() => void openExam()} /></Card>
  </View></ScreenContainer>;
}

function PagedList<T extends { id: number }>({ path, render }: { path: string; render: (item: T) => ReactNode }) {
  const copy = candidateHubCopy();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ['opportunities', user?.id, path, page], queryFn: async () => (await api.get<Page<T>>(`${path}${path.includes('?') ? '&' : '?'}page=${page}`)).data, retry: false, refetchInterval: path === '/messages' || path === '/candidate/notifications' ? 30_000 : false });
  if (query.isLoading) return <Loading />;
  return <View style={{ gap: spacing.md }}><MutationNotice error={query.error} fallback={copy.error} /><Button title={copy.refresh} variant="ghost" onPress={() => void query.refetch()} />
    {query.data?.data.length === 0 && <Body>{copy.empty}</Body>}{query.data?.data.map((item) => <Card key={item.id}>{render(item)}</Card>)}
    {query.data && query.data.last_page > 1 && <View style={{ gap: spacing.sm }}><Body>{query.data.current_page} / {query.data.last_page}</Body><Button title={copy.previous} variant="ghost" disabled={page <= 1} onPress={() => setPage(page - 1)} /><Button title={copy.next} variant="ghost" disabled={page >= query.data.last_page} onPress={() => setPage(page + 1)} /></View>}
  </View>;
}
function OfferDetails({ id, back, apply, busy }: { id: number; back: () => void; apply: () => void; busy: boolean }) {
  const copy = candidateHubCopy();
  const { user } = useAuth();
  const query = useQuery({ queryKey: ['opportunities', user?.id, 'offer', id], queryFn: async () => (await api.get<Offer>(`/offers/${id}`)).data, retry: false });
  return <View style={{ gap: spacing.md }}><Button title={copy.back} variant="ghost" onPress={back} />{query.isLoading && <Loading />}<MutationNotice error={query.error} />{query.data && <Card><ScreenHeader title={query.data.title} subtitle={query.data.city} /><Body>{query.data.description}</Body><Body>{query.data.requirements}</Body><Button title={copy.apply} loading={busy} onPress={apply} /></Card>}</View>;
}
function Thread({ id, back }: { id: number; back: () => void }) {
  const copy = candidateHubCopy();
  const { user } = useAuth();
  const client = useQueryClient();
  const [body, setBody] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const query = useQuery({ queryKey: ['opportunities', user?.id, 'thread', id], queryFn: async () => (await api.get<{ conversation: Conversation; messages: Message[] }>(`/messages/${id}`)).data, refetchInterval: 10_000, retry: false });
  useEffect(() => { if (query.data) void api.patch(`/messages/${id}/read`).then(() => client.invalidateQueries({ queryKey: ['opportunities', user?.id, '/messages'] })).catch(() => {}); }, [id, query.dataUpdatedAt, user?.id, client]);
  async function send() {
    if (!body.trim() || busy) return; setBusy(true); setError(null);
    try { await api.post(`/messages/${id}/messages`, { body }); setBody(''); await query.refetch(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <View style={{ gap: spacing.md }}><Button title={copy.back} variant="ghost" onPress={back} /><MutationNotice error={error || query.error} />{query.isLoading && <Loading />}{query.data?.messages.map((m) => <Card key={m.id}><Body>{m.is_mine ? copy.mine : m.sender_name}</Body><Body>{m.body}</Body></Card>)}<Field label={copy.write} value={body} onChangeText={setBody} multiline maxLength={5000} /><Button title={copy.send} loading={busy} disabled={!body.trim()} onPress={() => void send()} /></View>;
}
