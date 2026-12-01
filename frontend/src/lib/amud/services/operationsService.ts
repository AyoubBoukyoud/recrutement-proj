import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { timetablePath, type TimetableSession } from './timetableService';

export type CentreSettings = { id: number; name: string; phone: string | null; email: string | null; address: string | null; city: string | null; contact_person: string | null; description: string; theme: 'modern' | 'classic' | 'minimal'; published: boolean; version: number };
export type Lead = { id: number; name: string; phone: string | null; email: string | null; status: 'new' | 'contacted' | 'enrolled' | 'closed'; notes: string | null; version: number };
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type AttendanceRecord = { student_id: number; session_id?: number; status: AttendanceStatus; note: string | null; version: number };
export type AttendanceSheet = { students: { id: number; first_name: string; last_name: string }[]; records: AttendanceRecord[] };
export type TeacherPayment = { id: number; teacher_id: number; period: string; amount: number | string; paid_on: string; reference: string; note: string | null };
export type CentreMember = { user_id: number; name: string | null; phone: string | null; email: string | null; role: string; teacher_id: number | null; student_id: number | null };
export type Statistics = { month: string; students: number; sessions: number; attendance_recorded: number; attendance_present: number; student_revenue: number; teacher_paid: number; leads: number; enrolled_leads: number };
export type SelfService = { role: 'TEACHER' | 'STUDENT'; sessions: TimetableSession[]; payments: Pick<TeacherPayment, 'id' | 'period' | 'amount' | 'paid_on' | 'reference'>[]; attendance: AttendanceRecord[] };
const path = (center: number, suffix: string) => `${timetablePath(center)}/${suffix}`;
export const operationsService = {
  settings: (token: string, center: number) => apiGet<CentreSettings>(path(center, 'settings'), token),
  saveSettings: (token: string, center: number, data: CentreSettings) => apiPut<CentreSettings>(path(center, 'settings'), data, token),
  leads: (token: string, center: number) => apiGet<{ leads: Lead[] }>(path(center, 'leads'), token),
  saveLead: (token: string, center: number, data: Omit<Lead, 'id'>, id?: number) => id ? apiPut<Lead>(path(center, `leads/${id}`), data, token) : apiPost<Lead>(path(center, 'leads'), data, token),
  attendance: (token: string, center: number, session: number) => apiGet<AttendanceSheet>(path(center, `sessions/${session}/attendance`), token),
  saveAttendance: (token: string, center: number, session: number, records: AttendanceRecord[]) => apiPut<AttendanceSheet>(path(center, `sessions/${session}/attendance`), { records }, token),
  teacherPayments: (token: string, center: number, month: string) => apiGet<{ payments: TeacherPayment[] }>(path(center, `teacher-payments?month=${month}`), token),
  recordTeacherPayment: (token: string, center: number, payment: Omit<TeacherPayment, 'id'>) => apiPost<TeacherPayment>(path(center, 'teacher-payments'), payment, token),
  cancelTeacherPayment: (token: string, center: number, id: number) => apiDelete<void>(path(center, `teacher-payments/${id}`), token),
  statistics: (token: string, center: number, month: string) => apiGet<Statistics>(path(center, `statistics?month=${month}`), token),
  members: (token: string, center: number) => apiGet<{ members: CentreMember[] }>(path(center, 'members'), token),
  grantMember: (token: string, center: number, userId: number, role: string | null) => apiPut<{ message: string }>(path(center, 'members'), { user_id: userId, role }, token),
  linkMember: (token: string, center: number, member: Pick<CentreMember, 'user_id' | 'teacher_id' | 'student_id'>) => apiPut<{ members: CentreMember[] }>(path(center, 'members/identity'), member, token),
  me: (token: string, center: number) => apiGet<SelfService>(path(center, 'me'), token),
};
