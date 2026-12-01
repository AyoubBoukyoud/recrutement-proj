<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AdminActivityLog;
use App\Models\RecruitmentCenter;
use App\Models\TrainingSession;
use App\Services\Timetable\SchedulingService;
use App\Services\Training\TrainingHistory;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Live operations share the timetable's tenant and permissions. */
class TrainingOperationsController extends Controller
{
    private const PERIOD = 'regex:/^\d{4}-(0[1-9]|1[0-2])$/';

    public function __construct(private SchedulingService $access) {}

    public function settings(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, SchedulingService::WRITE_ROLES);

        return response()->json($this->presentSettings($center));
    }

    public function saveSettings(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, ['CENTER_OWNER', 'CENTER_ADMIN']);
        $data = $request->validate([
            'version' => ['required', 'integer', 'min:0'],
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'email' => ['sometimes', 'nullable', 'email', 'max:150'],
            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'city' => ['sometimes', 'nullable', 'string', 'max:100'],
            'contact_person' => ['sometimes', 'nullable', 'string', 'max:150'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'theme' => ['sometimes', Rule::in(['modern', 'classic', 'minimal'])],
            'published' => ['sometimes', 'boolean'],
        ]);
        DB::transaction(function () use ($request, $center, $data) {
            $this->access->lock($center);
            $center->refresh();
            $settings = json_decode($center->getRawOriginal('training_settings') ?? '{}', true);
            abort_if(($settings['version'] ?? 0) !== $data['version'], 409, 'Le centre a été modifié. Rechargez avant de sauvegarder.');
            $center->fill(array_intersect_key($data, array_flip(['name', 'phone', 'email', 'address', 'city', 'contact_person'])));
            $center->training_settings = json_encode([...$settings, ...array_intersect_key($data, array_flip(['description', 'theme', 'published'])), 'version' => $data['version'] + 1], JSON_THROW_ON_ERROR);
            $center->save();
            AdminActivityLog::record($request->user(), $center, 'training.settings.updated');
        }, 5);

        return response()->json($this->presentSettings($center));
    }

    /** Only explicitly published centres expose public contact/catalogue data. */
    public function publicSite(RecruitmentCenter $center): JsonResponse
    {
        $settings = $this->presentSettings($center);
        abort_unless($center->category === 'training_center' && $settings['published'], 404);
        unset($settings['version']);

        return response()->json([...$settings, 'formations' => DB::table('training_modules')->where('center_id', $center->id)->orderBy('name')->get(['id', 'name', 'level'])]);
    }

    public function leads(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, SchedulingService::WRITE_ROLES);

        return response()->json(['leads' => DB::table('training_leads')->where('center_id', $center->id)->orderByDesc('updated_at')->get()]);
    }

    public function saveLead(Request $request, RecruitmentCenter $center, ?int $id = null): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, SchedulingService::WRITE_ROLES);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:150'],
            'status' => ['required', Rule::in(['new', 'contacted', 'enrolled', 'closed'])],
            'notes' => ['nullable', 'string', 'max:2000'],
            'version' => [$id ? 'required' : 'sometimes', 'integer', 'min:1'],
        ]);
        $id = DB::transaction(function () use ($request, $center, $data, $id) {
            $this->access->lock($center);
            $query = DB::table('training_leads')->where('center_id', $center->id);
            $row = $id ? (clone $query)->where('id', $id)->first() : null;
            abort_if($id && ! $row, 404);
            abort_if($row && $row->version !== $data['version'], 409, 'Ce prospect a été modifié. Rechargez la liste.');
            unset($data['version']);
            $values = [...$data, 'updated_at' => now()];
            if ($id) {
                $query->where('id', $id)->update([...$values, 'version' => $row->version + 1]);
            } else {
                $id = DB::table('training_leads')->insertGetId([...$values, 'center_id' => $center->id, 'created_at' => now()]);
            }
            AdminActivityLog::record($request->user(), $center, 'training.lead.saved', ['lead_id' => $id]);

            return $id;
        }, 5);

        return response()->json(DB::table('training_leads')->where('id', $id)->first(), $request->isMethod('post') ? 201 : 200);
    }

    public function attendance(Request $request, RecruitmentCenter $center, int $session): JsonResponse
    {
        $this->authorizeSession($request, $center, $session);
        $course = TrainingSession::where('center_id', $center->id)->findOrFail($session);
        $roster = DB::table('training_students as s')->join('training_group_students as m', 'm.student_id', '=', 's.id')
            ->where('s.center_id', $center->id)->where('m.group_id', $course->group_id)
            ->where('m.joined_on', '<=', $course->date)
            ->where(fn ($q) => $q->whereNull('m.ended_on')->orWhere('m.ended_on', '>=', $course->date))
            ->distinct()->orderBy('s.last_name')->get(['s.id', 's.first_name', 's.last_name']);

        return response()->json(['students' => $roster, 'records' => DB::table('training_attendance')->where('session_id', $session)->get()]);
    }

    public function saveAttendance(Request $request, RecruitmentCenter $center, int $session): JsonResponse
    {
        $this->authorizeSession($request, $center, $session);
        $data = $request->validate([
            'records' => ['required', 'array', 'min:1', 'max:500'],
            'records.*.student_id' => ['required', 'integer', 'distinct'],
            'records.*.status' => ['required', Rule::in(['present', 'absent', 'late', 'excused'])],
            'records.*.note' => ['nullable', 'string', 'max:500'],
            'records.*.version' => ['required', 'integer', 'min:0'],
        ]);
        DB::transaction(function () use ($request, $center, $session, $data) {
            $this->access->lock($center);
            $course = TrainingSession::where('center_id', $center->id)->findOrFail($session);
            abort_if($course->date > TrainingHistory::today(), 422, 'Les présences ne peuvent pas être enregistrées avant le cours.');
            $roster = $this->attendance($request, $center, $session)->getData(true)['students'];
            $ids = array_column($roster, 'id');
            foreach ($data['records'] as $record) {
                abort_unless(in_array($record['student_id'], $ids, true), 422, 'Cet étudiant n’était pas inscrit à ce cours.');
                $query = DB::table('training_attendance')->where('session_id', $session)->where('student_id', $record['student_id']);
                $old = $query->first();
                abort_if(($old->version ?? 0) !== $record['version'], 409, 'La feuille d’appel a été modifiée. Rechargez-la.');
                $values = ['status' => $record['status'], 'note' => $record['note'] ?? null, 'recorded_by' => $request->user()->id, 'version' => $record['version'] + 1, 'updated_at' => now()];
                $old ? $query->update($values) : DB::table('training_attendance')->insert([...$values, 'center_id' => $center->id, 'session_id' => $session, 'student_id' => $record['student_id'], 'created_at' => now()]);
            }
            AdminActivityLog::record($request->user(), $center, 'training.attendance.saved', ['session_id' => $session]);
        }, 5);

        return $this->attendance($request, $center, $session);
    }

    public function teacherPayments(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, SchedulingService::FINANCE_ROLES);
        $data = $request->validate(['month' => ['required', self::PERIOD]]);

        return response()->json(['payments' => DB::table('training_teacher_payments')->where('center_id', $center->id)->where('period', $data['month'])->whereNull('deleted_at')->orderByDesc('paid_on')->get()]);
    }

    public function saveTeacherPayment(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, SchedulingService::FINANCE_ROLES);
        $data = $request->validate([
            'teacher_id' => ['required', 'integer', Rule::exists('training_teachers', 'id')->where('center_id', $center->id)],
            'period' => ['required', self::PERIOD],
            'amount' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'paid_on' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.TrainingHistory::today()],
            'reference' => ['required', 'string', 'max:100'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);
        $id = DB::transaction(function () use ($request, $center, $data) {
            $id = DB::table('training_teacher_payments')->insertGetId([...$data, 'amount' => round((float) $data['amount'], 2), 'center_id' => $center->id, 'recorded_by' => $request->user()->id, 'created_at' => now(), 'updated_at' => now()]);
            AdminActivityLog::record($request->user(), $center, 'training.teacher_payment.recorded', ['payment_id' => $id]);

            return $id;
        });

        return response()->json(DB::table('training_teacher_payments')->find($id), 201);
    }

    public function cancelTeacherPayment(Request $request, RecruitmentCenter $center, int $id): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, SchedulingService::FINANCE_ROLES);
        DB::transaction(function () use ($request, $center, $id) {
            $updated = DB::table('training_teacher_payments')->where('center_id', $center->id)->where('id', $id)->whereNull('deleted_at')->update(['deleted_at' => now(), 'updated_at' => now()]);
            abort_unless($updated, 404);
            AdminActivityLog::record($request->user(), $center, 'training.teacher_payment.canceled', ['payment_id' => $id]);
        });

        return response()->json(null, 204);
    }

    public function statistics(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, SchedulingService::FINANCE_ROLES);
        $data = $request->validate(['month' => ['required', self::PERIOD]]);
        $month = $data['month'];
        $sessions = DB::table('training_sessions')->where('center_id', $center->id)->whereBetween('date', [$month.'-01', CarbonImmutable::parse($month.'-01')->endOfMonth()->toDateString()]);
        $attendance = DB::table('training_attendance')->where('center_id', $center->id)->whereIn('session_id', (clone $sessions)->select('id'))->get();

        return response()->json([
            'month' => $month,
            'students' => DB::table('training_students')->where('center_id', $center->id)->where('status', 'active')->count(),
            'sessions' => $sessions->count(),
            'attendance_recorded' => $attendance->count(),
            'attendance_present' => $attendance->whereIn('status', ['present', 'late'])->count(),
            'student_revenue' => (float) DB::table('training_payments')->where('center_id', $center->id)->where('period', $month)->whereNull('deleted_at')->sum('amount'),
            'teacher_paid' => (float) DB::table('training_teacher_payments')->where('center_id', $center->id)->where('period', $month)->whereNull('deleted_at')->sum('amount'),
            'leads' => DB::table('training_leads')->where('center_id', $center->id)->count(),
            'enrolled_leads' => DB::table('training_leads')->where('center_id', $center->id)->where('status', 'enrolled')->count(),
        ]);
    }

    public function members(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, ['CENTER_OWNER', 'CENTER_ADMIN']);

        return response()->json(['members' => DB::table('training_center_members as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.center_id', $center->id)->get(['m.user_id', 'm.role', 'm.teacher_id', 'm.student_id', 'u.name', 'u.phone', 'u.email'])]);
    }

    public function linkMember(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorizeRoles($request->user(), $center, ['CENTER_OWNER', 'CENTER_ADMIN']);
        $data = $request->validate([
            'user_id' => ['required', 'integer'],
            'teacher_id' => ['present', 'nullable', 'integer', Rule::exists('training_teachers', 'id')->where('center_id', $center->id)],
            'student_id' => ['present', 'nullable', 'integer', Rule::exists('training_students', 'id')->where('center_id', $center->id)],
        ]);
        DB::transaction(function () use ($request, $center, $data) {
            $this->access->lock($center);
            $member = DB::table('training_center_members')->where('center_id', $center->id)->where('user_id', $data['user_id']);
            $row = $member->first();
            abort_unless($row, 404);
            abort_if($data['teacher_id'] && $row->role !== 'TEACHER', 422, 'Le compte doit avoir le rôle enseignant.');
            abort_if($data['student_id'] && $row->role !== 'STUDENT', 422, 'Le compte doit avoir le rôle étudiant.');
            foreach (['teacher_id', 'student_id'] as $key) {
                abort_if($data[$key] && DB::table('training_center_members')->where('center_id', $center->id)->where($key, $data[$key])->where('user_id', '!=', $data['user_id'])->exists(), 422, 'Ce dossier est déjà lié à un autre compte.');
            }
            $member->update(['teacher_id' => $data['teacher_id'], 'student_id' => $data['student_id'], 'updated_at' => now()]);
            AdminActivityLog::record($request->user(), $center, 'training.member.linked', $data);
        }, 5);

        return $this->members($request, $center);
    }

    public function selfService(Request $request, RecruitmentCenter $center): JsonResponse
    {
        $this->access->authorize($request->user(), $center);
        $member = DB::table('training_center_members')->where('center_id', $center->id)->where('user_id', $request->user()->id)->first();
        abort_unless($member && in_array($member->role, ['TEACHER', 'STUDENT'], true), 403);
        $teacher = $member->role === 'TEACHER';
        $id = $teacher ? $member->teacher_id : $member->student_id;
        abort_unless($id, 422, 'La direction doit lier votre compte à votre dossier dans les paramètres du centre.');
        $sessions = TrainingSession::where('center_id', $center->id);
        if ($teacher) {
            $sessions->where('teacher_id', $id);
        } else {
            $sessions->whereExists(fn ($q) => $q->selectRaw('1')->from('training_group_students as m')->whereColumn('m.group_id', 'training_sessions.group_id')->where('m.student_id', $id)->whereColumn('m.joined_on', '<=', 'training_sessions.date')->where(fn ($w) => $w->whereNull('m.ended_on')->orWhereColumn('m.ended_on', '>=', 'training_sessions.date')));
        }
        $from = now(SchedulingService::TIMEZONE)->startOfMonth()->toDateString();
        $to = now(SchedulingService::TIMEZONE)->addMonth()->endOfMonth()->toDateString();
        $courses = $sessions->whereBetween('date', [$from, $to])->orderBy('date')->orderBy('start_time')->limit(500)->get();
        $payments = DB::table($teacher ? 'training_teacher_payments' : 'training_payments')->where('center_id', $center->id)->where($teacher ? 'teacher_id' : 'student_id', $id)->whereNull('deleted_at')->orderByDesc('paid_on')->limit(100)->get(['id', 'period', 'amount', 'paid_on', 'reference']);
        $attendance = DB::table('training_attendance')->where('center_id', $center->id)->whereIn('session_id', $courses->pluck('id'))->when(! $teacher, fn ($q) => $q->where('student_id', $id))->get();

        return response()->json(['role' => $member->role, 'sessions' => $courses, 'payments' => $payments, 'attendance' => $attendance]);
    }

    private function authorizeSession(Request $request, RecruitmentCenter $center, int $session): void
    {
        $this->access->authorizeRoles($request->user(), $center, [...SchedulingService::WRITE_ROLES, 'TEACHER']);
        $course = TrainingSession::where('center_id', $center->id)->findOrFail($session);
        if (! $request->user()->hasRole('Administrator') && $this->access->memberRole($request->user(), $center->id) === 'TEACHER') {
            $teacherId = DB::table('training_center_members')->where('center_id', $center->id)->where('user_id', $request->user()->id)->value('teacher_id');
            abort_unless($teacherId && (int) $teacherId === $course->teacher_id, 403);
        }
    }

    private function presentSettings(RecruitmentCenter $center): array
    {
        return [
            ...array_intersect_key($center->toArray(), array_flip(['id', 'name', 'phone', 'email', 'address', 'city', 'contact_person'])),
            ...['description' => '', 'theme' => 'modern', 'published' => false, 'version' => 0],
            ...json_decode($center->getRawOriginal('training_settings') ?? '{}', true),
        ];
    }
}
