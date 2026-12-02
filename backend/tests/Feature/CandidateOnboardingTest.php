<?php

namespace Tests\Feature;

use App\Models\CandidateProfile;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * The "complete your account" modal: name and email required, photo optional,
 * only missing steps asked, every state kept on the server.
 */
class CandidateOnboardingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
        Storage::fake('local');
    }

    /** A phone sign-in: a confirmed number and nothing else. */
    private function phoneCandidate(): User
    {
        $user = User::factory()->create(['name' => null, 'email' => null, 'phone' => '+212600000123']);
        $user->assignRole('User');
        $this->actingAs($user, 'sanctum');

        return $user;
    }

    /** A Google sign-in that has since confirmed its number. */
    private function googleCandidate(): User
    {
        $user = User::factory()->create([
            'name' => 'Amina El Idrissi', 'email' => 'amina@gmail.com', 'google_id' => 'google-sub-9',
        ]);
        $user->assignRole('User');
        $this->actingAs($user, 'sanctum');

        return $user;
    }

    private function pending(): array
    {
        return $this->getJson('/api/candidate/onboarding')->assertOk()->json('pending');
    }

    public function test_a_phone_sign_in_is_asked_for_every_step(): void
    {
        $this->phoneCandidate();

        $this->getJson('/api/candidate/onboarding')
            ->assertOk()
            ->assertJsonPath('pending', ['name', 'email', 'photo'])
            ->assertJsonPath('complete', false)
            ->assertJsonPath('completed_at', null)
            ->assertJsonPath('prefill.first_name', null)
            ->assertJsonPath('steps.2.required', false);
    }

    public function test_a_google_sign_in_skips_the_email_and_starts_from_the_google_name(): void
    {
        $this->googleCandidate();

        $this->getJson('/api/candidate/onboarding')
            ->assertOk()
            ->assertJsonPath('pending', ['name', 'photo'])
            ->assertJsonPath('prefill.first_name', 'Amina')
            ->assertJsonPath('prefill.last_name', 'El Idrissi')
            ->assertJsonPath('prefill.email', 'amina@gmail.com');
    }

    public function test_a_dossier_that_already_has_a_name_is_not_asked_again(): void
    {
        $user = $this->googleCandidate();
        $user->candidateProfile()->create(['first_name' => 'Amina', 'last_name' => 'Idrissi']);

        $this->assertSame(['photo'], $this->pending());
    }

    public function test_the_name_is_validated_then_saved_on_the_dossier_and_the_account(): void
    {
        $user = $this->phoneCandidate();

        $this->putJson('/api/candidate/onboarding/name', [])
            ->assertStatus(422)->assertJsonValidationErrors(['first_name', 'last_name']);
        $this->putJson('/api/candidate/onboarding/name', ['first_name' => 'Y4ssin', 'last_name' => 'B'])
            ->assertStatus(422)->assertJsonValidationErrors(['first_name', 'last_name']);
        $this->assertSame(['name', 'email', 'photo'], $this->pending());

        $this->putJson('/api/candidate/onboarding/name', ['first_name' => ' Aït-Ali ', 'last_name' => 'El Idrissi'])
            ->assertOk()
            ->assertJsonPath('pending', ['email', 'photo']);

        $this->assertSame('Aït-Ali', $user->candidateProfile->fresh()->first_name);
        $this->assertSame('El Idrissi', $user->candidateProfile->fresh()->last_name);
        $this->assertSame('Aït-Ali El Idrissi', $user->fresh()->name);
    }

    public function test_the_email_must_be_valid_and_unused(): void
    {
        User::factory()->create(['email' => 'taken@example.com']);
        $user = $this->phoneCandidate();

        $this->putJson('/api/candidate/onboarding/email', ['email' => 'not-an-email'])
            ->assertStatus(422)->assertJsonValidationErrors('email');
        $this->putJson('/api/candidate/onboarding/email', ['email' => ' Taken@Example.com '])
            ->assertStatus(422)->assertJsonValidationErrors('email');

        $this->putJson('/api/candidate/onboarding/email', ['email' => ' Yassin@Example.com '])
            ->assertOk()
            ->assertJsonPath('pending', ['name', 'photo']);

        $user->refresh();
        $this->assertSame('yassin@example.com', $user->email);
        // Typed, not proved: Google must not treat it as the owner's address.
        $this->assertNull($user->email_verified_at);
    }

    public function test_an_existing_email_is_not_replaced_through_this_flow(): void
    {
        $user = $this->googleCandidate();

        $this->putJson('/api/candidate/onboarding/email', ['email' => 'other@example.com'])->assertStatus(409);
        $this->assertSame('amina@gmail.com', $user->fresh()->email);
    }

    public function test_the_photo_is_validated_stored_privately_and_replaced(): void
    {
        $user = $this->googleCandidate();

        $this->postJson('/api/candidate/profile/photo', ['photo' => UploadedFile::fake()->create('cv.pdf', 20, 'application/pdf')])
            ->assertStatus(422)->assertJsonValidationErrors('photo');
        $this->postJson('/api/candidate/profile/photo', ['photo' => UploadedFile::fake()->image('big.jpg')->size(6000)])
            ->assertStatus(422)->assertJsonValidationErrors('photo');

        $first = $this->postJson('/api/candidate/profile/photo', ['photo' => UploadedFile::fake()->image('me.jpg', 400, 400)])
            ->assertOk()
            ->assertJsonPath('pending', ['name']);
        $this->assertNotNull($first->json('photo_url'));
        $firstPath = $user->candidateProfile->fresh()->photo_path;
        Storage::disk('local')->assertExists($firstPath);

        $this->postJson('/api/candidate/profile/photo', ['photo' => UploadedFile::fake()->image('me2.png', 400, 400)])->assertOk();
        Storage::disk('local')->assertMissing($firstPath);
        Storage::disk('local')->assertExists($user->candidateProfile->fresh()->photo_path);
    }

    public function test_skipping_the_photo_completes_the_flow_and_is_remembered(): void
    {
        $user = $this->googleCandidate();
        $this->putJson('/api/candidate/onboarding/name', ['first_name' => 'Amina', 'last_name' => 'El Idrissi'])->assertOk();

        $this->postJson('/api/candidate/onboarding/photo/skip')
            ->assertOk()
            ->assertJsonPath('pending', [])
            ->assertJsonPath('complete', true)
            ->assertJsonPath('steps.2.skipped', true);

        $profile = $user->candidateProfile->fresh();
        $this->assertNotNull($profile->photo_skipped_at);
        $this->assertNotNull($profile->onboarding_completed_at);

        // Another device, another day: nothing to ask.
        $this->getJson('/api/candidate/onboarding')->assertOk()->assertJsonPath('complete', true);
    }

    public function test_the_required_steps_cannot_be_skipped(): void
    {
        $this->phoneCandidate();

        $this->postJson('/api/candidate/onboarding/photo/skip')->assertOk()
            ->assertJsonPath('pending', ['name', 'email'])
            ->assertJsonPath('complete', false);
    }

    public function test_a_photo_added_later_and_removed_does_not_reopen_a_completed_flow(): void
    {
        $user = $this->googleCandidate();
        $this->putJson('/api/candidate/onboarding/name', ['first_name' => 'Amina', 'last_name' => 'El Idrissi']);
        $this->postJson('/api/candidate/onboarding/photo/skip')->assertJsonPath('complete', true);

        // Added later from "Mon compte", then removed.
        $this->postJson('/api/candidate/profile/photo', ['photo' => UploadedFile::fake()->image('me.jpg')])
            ->assertOk()->assertJsonPath('steps.2.done', true);
        $path = $user->candidateProfile->fresh()->photo_path;
        $this->deleteJson('/api/candidate/profile/photo')->assertOk()
            ->assertJsonPath('complete', true)
            ->assertJsonPath('photo_url', null);
        Storage::disk('local')->assertMissing($path);
    }

    public function test_a_required_field_that_goes_missing_again_is_asked_for_again(): void
    {
        $user = $this->googleCandidate();
        $this->putJson('/api/candidate/onboarding/name', ['first_name' => 'Amina', 'last_name' => 'El Idrissi']);
        $this->postJson('/api/candidate/onboarding/photo/skip')->assertJsonPath('complete', true);

        // e.g. an administrator cleared the address.
        $user->forceFill(['email' => null])->save();

        $this->assertSame(['email'], $this->pending());
    }

    public function test_the_photo_is_shown_to_its_owner_but_not_to_strangers(): void
    {
        $this->googleCandidate();
        $this->postJson('/api/candidate/profile/photo', ['photo' => UploadedFile::fake()->image('me.jpg')])->assertOk();
        $this->assertNotNull($this->getJson('/api/candidate/profile')->assertOk()->json('photo_url'));

        $stranger = User::factory()->create();
        $stranger->assignRole('User');
        $profile = CandidateProfile::whereNotNull('photo_path')->sole();
        $this->actingAs($stranger, 'sanctum');
        $this->assertNull($profile->fresh()->photo_url);
    }

    public function test_the_steps_need_a_session_and_a_confirmed_phone(): void
    {
        $this->getJson('/api/candidate/onboarding')->assertUnauthorized();

        $unverified = User::factory()->create(['phone' => null, 'phone_verified_at' => null, 'google_id' => 'g-1']);
        $unverified->assignRole('User');
        $this->actingAs($unverified, 'sanctum');
        $this->getJson('/api/candidate/onboarding')->assertForbidden()->assertJsonPath('reason', 'phone_unverified');
    }
}
