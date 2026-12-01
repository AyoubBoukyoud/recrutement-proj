'use client';

import { type ReactNode } from 'react';
import { StudentShell } from '@/components/amud/StudentShell';
import { CentreShellFrame } from '@/components/amud/CentreShell';
import { TimetableScopeProvider } from '@/lib/amud/timetable/useTimetable';
import { SelfServiceWorkspace } from '@/components/amud/centre/training/SelfServiceWorkspace';
import { usePresentationAccess } from '@/lib/amud/useTrainingDemo';

export default function Layout({ children }: { children: ReactNode }) {
  const presentation = usePresentationAccess();
  return presentation ? <StudentShell>{children}</StudentShell> : <TimetableScopeProvider><CentreShellFrame><SelfServiceWorkspace /></CentreShellFrame></TimetableScopeProvider>;
}
