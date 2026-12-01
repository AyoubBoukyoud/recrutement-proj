'use client';

import dynamic from 'next/dynamic';
import { LoadingState } from '@/components/amud/ui';
import { useTrainingDemo } from '@/lib/amud/useTrainingDemo';
import { FormationsWorkspace } from '@/components/amud/centre/training/ResourceWorkspaces';

const LegacyPage = dynamic(() => import('@/components/amud/centre/legacy/LegacyOperationsTarifsPage'), { loading: () => <LoadingState /> });
export default function Page() {
  return useTrainingDemo() ? <LegacyPage /> : <FormationsWorkspace />;
}
