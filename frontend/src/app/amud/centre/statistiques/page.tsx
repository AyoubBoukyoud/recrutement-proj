'use client';

import dynamic from 'next/dynamic';
import { LoadingState } from '@/components/amud/ui';
import { useTrainingDemo } from '@/lib/amud/useTrainingDemo';
import { OperationsWorkspace } from '@/components/amud/centre/training/OperationsWorkspaces';

const LegacyPage = dynamic(() => import('@/components/amud/centre/legacy/LegacyOperationsStatistiquesPage'), { loading: () => <LoadingState /> });
export default function Page() {
  return useTrainingDemo() ? <LegacyPage /> : <OperationsWorkspace kind="statistics" />;
}
