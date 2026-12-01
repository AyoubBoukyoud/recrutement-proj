import { notFound } from 'next/navigation';
import type { CentreSettings } from '@/lib/amud/services/operationsService';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const configured = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
  const base = configured?.startsWith('http') ? configured : 'http://localhost:8000/api';
  const response = await fetch(`${base.replace(/\/$/, '')}/training-centers/${id}/public`, { cache: 'no-store' });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('La présentation du centre est momentanément indisponible.');
  const center: CentreSettings & { formations: { id: number; name: string; level: string | null }[] } = await response.json();
  const theme = center.theme === 'classic' ? 'bg-stone-50 text-stone-900 font-serif' : center.theme === 'minimal' ? 'bg-white text-neutral-900' : 'bg-slate-950 text-white';
  return <main className={`min-h-screen px-6 py-16 ${theme}`}><div className="mx-auto max-w-3xl space-y-8"><header><p>Centre de formation · {center.city}</p><h1 className="mt-3 text-4xl font-bold">{center.name}</h1></header><p className="whitespace-pre-line text-lg">{center.description}</p>
    <section><h2 className="mb-4 text-2xl font-bold">Nos formations</h2><ul className="space-y-3">{center.formations.map((f) => <li key={f.id}>{f.name}{f.level ? ` · ${f.level}` : ''}</li>)}</ul></section>
    <section className="space-y-2"><h2 className="text-2xl font-bold">Nous contacter</h2>{center.phone && <p><a href={`tel:${center.phone.replace(/[^+\d]/g, '')}`}>{center.phone}</a></p>}{center.email && <p><a href={`mailto:${center.email}`}>{center.email}</a></p>}{center.address && <p>{center.address}</p>}</section>
  </div></main>;
}
