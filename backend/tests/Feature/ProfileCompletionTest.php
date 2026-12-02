<?php

namespace Tests\Feature;

use App\Models\CandidateProfile;
use App\Models\User;
use App\Services\CandidateProfileResolver;
use App\Services\ProfileCompleteness;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Profile completion where the administrator sees it: per candidate in the
 * list, section by section on a dossier, and across the platform on the
 * dashboard — all from ProfileCompleteness, like the candidate's own view.
 */
class ProfileCompletionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
        Storage::fake('local');
    }

    private function admin(): User
    {
        $admin = User::factory()->create();
        $admin->assignRole('Administrator');
        $this->actingAs($admin, 'sanctum');

        return $admin;
    }

    /** Nothing but an account. 0 %. */
    private function emptyProfile(): CandidateProfile
    {
        $user = User::factory()->create();
        $user->assignRole('User');

        return CandidateProfileResolver::resolve($user);
    }

    /** Every required section, nothing optional: 5 of 8 = 63 %. */
    private function requiredOnly(): CandidateProfile
    {
        $profile = CandidateProfile::factory()->create();
        $profile->educations()->create(['level' => 'bachelor', 'field' => 'Nursing']);
        $profile->languages()->create(['language' => 'de', 'cefr_level' => 'B1']);

        return $profile;
    }

    /** All eight sections: 100 %. */
    private function fullProfile(): CandidateProfile
    {
        $profile = $this->requiredOnly();
        $profile->update(['presentation_video_path' => 'videos/intro.mp4']);
        $profile->documents()->create(['type' => 'cv', 'file_path' => 'documents/cv.pdf', 'ocr_status' => 'completed']);
        $profile->documents()->create(['type' => 'certificate', 'file_path' => 'documents/c.pdf', 'ocr_status' => 'completed']);

        return $profile;
    }

    public function test_the_fixtures_sit_where_expected(): void
    {
        $this->assertSame(0, ProfileCompleteness::for($this->emptyProfile())['percent']);
        $this->assertSame(63, ProfileCompleteness::for($this->requiredOnly())['percent']);
        $this->assertSame(100, ProfileCompleteness::for($this->fullProfile())['percent']);
    }

    public function test_the_dashboard_reports_how_complete_profiles_are(): void
    {
        $this->emptyProfile();
        $this->requiredOnly();
        $this->fullProfile();
        $this->admin();

        $this->getJson('/api/admin/metrics')
            ->assertOk()
            ->assertJsonPath('candidates.completion', [
                'average' => 54, // (0 + 63 + 100) / 3
                'complete' => 1,
                'advanced' => 1,
                'started' => 1,
                'total' => 3,
            ]);
    }

    public function test_the_dashboard_handles_no_candidates_at_all(): void
    {
        $this->admin();

        $this->getJson('/api/admin/metrics')
            ->assertOk()
            ->assertJsonPath('candidates.completion.average', 0)
            ->assertJsonPath('candidates.completion.total', 0);
    }

    public function test_the_list_shows_each_candidates_percentage_missing_steps_and_photo(): void
    {
        $empty = $this->emptyProfile();
        $full = $this->fullProfile();
        $full->update(['photo_path' => UploadedFile::fake()->image('me.jpg')->store('profile-photos', 'local')]);
        $this->admin();

        $rows = collect($this->getJson('/api/admin/candidates')->assertOk()->json('data'))->keyBy('id');

        $this->assertSame(0, $rows[$empty->id]['completion_percent']);
        $this->assertSame(['personal', 'education', 'languages', 'availability', 'consents'], $rows[$empty->id]['missing_required']);
        $this->assertNull($rows[$empty->id]['photo_url']);

        $this->assertSame(100, $rows[$full->id]['completion_percent']);
        $this->assertSame([], $rows[$full->id]['missing_required']);
        $this->assertNotNull($rows[$full->id]['photo_url']);
    }

    public function test_the_list_can_be_narrowed_to_profiles_missing_a_required_step(): void
    {
        $empty = $this->emptyProfile();
        $done = $this->requiredOnly();
        $this->admin();

        $this->assertSame([$empty->id], collect($this->getJson('/api/admin/candidates?profile_complete=0')->json('data'))->pluck('id')->all());
        $this->assertSame([$done->id], collect($this->getJson('/api/admin/candidates?profile_complete=1')->json('data'))->pluck('id')->all());
    }

    public function test_a_dossier_lists_every_section_for_the_administrator(): void
    {
        $profile = $this->requiredOnly();
        $this->admin();

        $response = $this->getJson("/api/admin/candidates/{$profile->id}")->assertOk();

        $this->assertSame(63, $response->json('completeness.percent'));
        $this->assertSame(
            ['video' => false, 'cv' => false, 'certificates' => false],
            collect($response->json('completeness.sections'))->where('required', false)->pluck('complete', 'key')->all(),
        );
    }
}
