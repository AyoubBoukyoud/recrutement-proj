<?php

namespace Tests\Feature;

use App\Models\RecruitmentCenter;
use App\Models\User;
use App\Services\Training\TrainingHistory;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class TrainingOperationsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private RecruitmentCenter $center;

    private string $base;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->admin = User::factory()->create();
        $this->admin->assignRole('Administrator');
        $this->center = RecruitmentCenter::create(['name' => 'Centre réel', 'category' => 'training_center', 'created_by' => $this->admin->id]);
        $this->base = '/api/timetable/centers/'.$this->center->id;
        $this->actingAs($this->admin, 'sanctum');
    }

    private function member(string $role, array $links = []): User
    {
        $user = User::factory()->create();
        $user->assignRole('Training Center');
        DB::table('training_center_members')->insert(['center_id' => $this->center->id, 'user_id' => $user->id, 'role' => $role, ...$links, 'created_at' => now(), 'updated_at' => now()]);

        return $user;
    }

    private function course(): array
    {
        $resources = [];
        foreach (['teachers', 'modules', 'groups', 'rooms'] as $kind) {
            $resources[$kind] = $this->postJson($this->base.'/resources/'.$kind, ['name' => $kind])->assertCreated()->json('id');
        }
        $student = $this->postJson($this->base.'/students', ['first_name' => 'Sara', 'last_name' => 'El Idrissi', 'group_ids' => [$resources['groups']]])->assertCreated()->json('id');
        $session = $this->postJson($this->base.'/sessions', ['teacher_id' => $resources['teachers'], 'module_id' => $resources['modules'], 'group_id' => $resources['groups'], 'room_id' => $resources['rooms'], 'date' => TrainingHistory::today(), 'start_time' => '09:00', 'end_time' => '10:00', 'request_key' => (string) Str::uuid()])->assertCreated()->json('id');

        return [$resources, $student, $session];
    }

    public function test_settings_publish_only_explicit_public_fields_and_reject_stale_edits(): void
    {
        $this->getJson('/api/training-centers/'.$this->center->id.'/public')->assertNotFound();
        $this->putJson($this->base.'/settings', ['version' => 0, 'name' => 'Centre publié', 'description' => 'Cours de langue', 'published' => true, 'theme' => 'minimal'])->assertOk()->assertJsonPath('version', 1);
        $this->putJson($this->base.'/settings', ['version' => 0, 'name' => 'Ancienne édition'])->assertConflict();
        $this->getJson('/api/training-centers/'.$this->center->id.'/public')->assertOk()->assertJsonPath('name', 'Centre publié')->assertJsonMissingPath('training_settings')->assertJsonMissingPath('created_by')->assertJsonMissingPath('version');
        $this->putJson($this->base.'/settings', ['version' => 1, 'published' => false])->assertOk();
        $this->getJson('/api/training-centers/'.$this->center->id.'/public')->assertNotFound();
    }

    public function test_leads_are_tenant_scoped_and_concurrent_edits_are_rejected(): void
    {
        $lead = $this->postJson($this->base.'/leads', ['name' => 'Amine', 'status' => 'new'])->assertCreated()->json();
        $other = RecruitmentCenter::create(['name' => 'Autre', 'category' => 'training_center', 'created_by' => $this->admin->id]);
        $this->putJson('/api/timetable/centers/'.$other->id.'/leads/'.$lead['id'], ['name' => 'Volé', 'status' => 'closed', 'version' => 1])->assertNotFound();
        $this->putJson($this->base.'/leads/'.$lead['id'], ['name' => 'Amine', 'status' => 'enrolled', 'version' => 1])->assertOk()->assertJsonPath('version', 2);
        $this->putJson($this->base.'/leads/'.$lead['id'], ['name' => 'Amine', 'status' => 'closed', 'version' => 1])->assertConflict();
        $this->actingAs($this->member('STUDENT'), 'sanctum')->getJson($this->base.'/leads')->assertForbidden();
    }

    public function test_attendance_checks_historical_roster_and_atomic_version_conflicts(): void
    {
        [, $student, $session] = $this->course();
        $this->getJson($this->base.'/sessions/'.$session.'/attendance')->assertOk()->assertJsonCount(1, 'students');
        $record = ['student_id' => $student, 'status' => 'late', 'version' => 0];
        $this->putJson($this->base.'/sessions/'.$session.'/attendance', ['records' => [$record]])->assertOk()->assertJsonPath('records.0.version', 1);
        $this->putJson($this->base.'/sessions/'.$session.'/attendance', ['records' => [$record]])->assertConflict();
        $this->putJson($this->base.'/sessions/'.$session.'/attendance', ['records' => [[...$record, 'student_id' => 999]]])->assertUnprocessable();
        $this->assertDatabaseHas('training_attendance', ['student_id' => $student, 'status' => 'late', 'version' => 1]);
    }

    public function test_teacher_can_record_only_their_own_course_and_student_cannot_read_rosters(): void
    {
        [$resources, $student, $session] = $this->course();
        $teacher = $this->member('TEACHER', ['teacher_id' => $resources['teachers']]);
        $this->actingAs($teacher, 'sanctum')->putJson($this->base.'/sessions/'.$session.'/attendance', ['records' => [['student_id' => $student, 'status' => 'present', 'version' => 0]]])->assertOk();
        $this->actingAs($this->member('TEACHER'), 'sanctum')->getJson($this->base.'/sessions/'.$session.'/attendance')->assertForbidden();
        $this->actingAs($this->member('STUDENT'), 'sanctum')->getJson($this->base.'/sessions/'.$session.'/attendance')->assertForbidden();
    }

    public function test_teacher_payments_are_audited_canceled_and_reported_without_double_counting(): void
    {
        [$resources] = $this->course();
        $month = substr(TrainingHistory::today(), 0, 7);
        $payment = $this->postJson($this->base.'/teacher-payments', ['teacher_id' => $resources['teachers'], 'period' => $month, 'amount' => 450, 'paid_on' => TrainingHistory::today(), 'reference' => 'BANK-1'])->assertCreated()->json('id');
        $this->getJson($this->base.'/statistics?month='.$month)->assertOk()->assertJsonPath('teacher_paid', 450)->assertJsonPath('sessions', 1);
        $this->deleteJson($this->base.'/teacher-payments/'.$payment)->assertNoContent();
        $this->getJson($this->base.'/statistics?month='.$month)->assertOk()->assertJsonPath('teacher_paid', 0);
        $this->assertDatabaseHas('admin_activity_logs', ['action' => 'training.teacher_payment.canceled']);
        $this->assertNotNull(DB::table('training_teacher_payments')->find($payment)->deleted_at);
        $this->actingAs($this->member('COORDINATOR'), 'sanctum')->getJson($this->base.'/teacher-payments?month='.$month)->assertForbidden();
    }

    public function test_personal_workspace_uses_server_identity_and_never_another_students_payments(): void
    {
        [$resources, $student] = $this->course();
        $second = $this->postJson($this->base.'/students', ['first_name' => 'Autre', 'last_name' => 'Étudiant'])->json('id');
        $month = substr(TrainingHistory::today(), 0, 7);
        foreach ([$student, $second] as $id) {
            $this->postJson($this->base.'/payments', ['student_id' => $id, 'period' => $month, 'amount' => 600, 'paid_on' => TrainingHistory::today(), 'method' => 'cash'])->assertCreated();
        }
        $user = $this->member('STUDENT');
        $this->putJson($this->base.'/members/identity', ['user_id' => $user->id, 'teacher_id' => null, 'student_id' => $student])->assertOk();
        $this->actingAs($user, 'sanctum')->getJson($this->base.'/me?student_id='.$second)->assertOk()->assertJsonCount(1, 'payments')->assertJsonCount(1, 'sessions')->assertJsonMissingPath('payments.0.recorded_by');
        $this->getJson($this->base.'/members')->assertForbidden();
        $this->putJson($this->base.'/members/identity', ['user_id' => $user->id, 'teacher_id' => $resources['teachers'], 'student_id' => null])->assertForbidden();
    }
}
