'use client';

import { type ReactNode } from 'react';
import { TeacherShell } from '@/components/amud/TeacherShell';
import { CentreShellFrame } from '@/components/amud/CentreShell';
import { TimetableScopeProvider } from '@/lib/amud/timetable/useTimetable';
import { SelfServiceWorkspace } from '@/components/amud/centre/training/SelfServiceWorkspace';
import { usePresentationAccess } from '@/lib/amud/useTrainingDemo';

export default function Layout({ children }: { children: ReactNode }) {
  const presentation = usePresentationAccess();
  return presentation ? <TeacherShell>{children}</TeacherShell> : <TimetableScopeProvider><CentreShellFrame><SelfServiceWorkspace /></CentreShellFrame></TimetableScopeProvider>;
}
