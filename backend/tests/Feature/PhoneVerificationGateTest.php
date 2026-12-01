<?php

namespace Tests\Feature;

use App\Models\OtpCode;
use App\Models\User;
use App\Services\CandidateProfileResolver;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\TestCase;

/**
 * An account opened with Google, or carrying a number nobody confirmed, must
 * prove a phone number before it reaches the rest of the API.
 */
class PhoneVerificationGateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
        $this->withoutMiddleware(ThrottleRequests::class);

        config()->set('otp.channels', ['log']);
        config()->set('otp.expose_code_in_response', true);
    }

    private function asDevice(string $token): static
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token);
    }

    /** A first Google sign-in: verified email, no phone. */
    private function googleAccount(string $sub = 'google-sub-1', string $email = 'amina@gmail.com'): User
    {
        $user = User::factory()->create([
            'google_id' => $sub,
            'email' => $email,
            'phone' => null,
            'phone_verified_at' => null,
            'name' => 'Amina El Idrissi',
        ]);
        $user->assignRole('User');

        return $user;
    }

    private function sessionFor(User $user): string
    {
        return $user->createToken('Amud Skills PWA')->plainTextToken;
    }

    private function confirmPhone(string $token, string $phone)
    {
        $code = $this->asDevice($token)
            ->postJson('/api/auth/phone/change', ['phone' => $phone])
            ->assertOk()
            ->json('debug_otp_code');

        return $this->asDevice($token)->postJson('/api/auth/phone/change/confirm', ['phone' => $phone, 'code' => $code]);
    }

    public function test_an_account_without_a_confirmed_phone_only_reaches_the_auth_routes(): void
    {
        $token = $this->sessionFor($this->googleAccount());

        $this->asDevice($token)->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('phone_verified', false);
        $this->asDevice($token)->getJson('/api/auth/sessions')->assertOk();

        $this->asDevice($token)->getJson('/api/candidate/profile')
            ->assertForbidden()
            ->assertJsonPath('reason', 'phone_unverified');
        $this->asDevice($token)->getJson('/api/offers')
            ->assertForbidden()
            ->assertJsonPath('reason', 'phone_unverified');
    }

    public function test_the_session_payload_says_whether_the_phone_is_confirmed(): void
    {
        $code = $this->postJson('/api/auth/otp/request', ['phone' => '+212600000001'])->json('debug_otp_code');

        $this->postJson('/api/auth/otp/verify', ['phone' => '+212600000001', 'code' => $code])
            ->assertOk()
            ->assertJsonPath('user.phone_verified', true);
    }

    public function test_adding_a_free_number_opens_the_app_without_signing_out_other_devices(): void
    {
        $user = $this->googleAccount();
        $token = $this->sessionFor($user);
        $other = $this->sessionFor($user);

        $this->confirmPhone($token, '+212611111111')
            ->assertOk()
            ->assertJsonPath('user.phone', '+212611111111')
            ->assertJsonPath('user.phone_verified', true)
            ->assertJsonPath('sessions_revoked', 0)
            ->assertJsonPath('account_switched', false);

        $this->assertNotNull($user->fresh()->phone_verified_at);
        $this->asDevice($token)->getJson('/api/candidate/profile')->assertOk();
        $this->asDevice($other)->getJson('/api/candidate/profile')->assertOk();
    }

    public function test_an_unconfirmed_number_already_on_the_account_can_be_confirmed(): void
    {
        // e.g. reassigned by an administrator, then reached through Google.
        $user = $this->googleAccount();
        $user->forceFill(['phone' => '+212622222222'])->save();
        $token = $this->sessionFor($user);

        $this->asDevice($token)->getJson('/api/candidate/profile')->assertForbidden();

        $this->confirmPhone($token, '+212622222222')->assertOk()->assertJsonPath('user.phone', '+212622222222');
        $this->asDevice($token)->getJson('/api/candidate/profile')->assertOk();
    }

    public function test_a_shell_left_by_an_abandoned_phone_sign_in_gives_way(): void
    {
        // The person typed their number first, never entered the code, then
        // came back with Google.
        $this->postJson('/api/auth/otp/request', ['phone' => '+212633333333'])->assertOk();
        $shell = User::where('phone', '+212633333333')->sole();

        $user = $this->googleAccount();
        $token = $this->sessionFor($user);

        $this->confirmPhone($token, '+212633333333')->assertOk()->assertJsonPath('account_switched', false);

        $this->assertNull(User::find($shell->id));
        $this->assertSame('+212633333333', $user->fresh()->phone);
    }

    public function test_a_new_google_account_proving_an_existing_accounts_number_joins_that_account(): void
    {
        $owner = User::factory()->create(['phone' => '+212644444444', 'email' => null, 'name' => null]);
        $owner->assignRole('User');
        CandidateProfileResolver::resolve($owner);

        $google = $this->googleAccount();
        $token = $this->sessionFor($google);

        $response = $this->confirmPhone($token, '+212644444444')
            ->assertOk()
            ->assertJsonPath('account_switched', true)
            ->assertJsonPath('user.id', $owner->id)
            ->assertJsonPath('user.phone_verified', true);

        $this->assertNull(User::find($google->id));
        $owner->refresh();
        $this->assertSame('google-sub-1', $owner->google_id);
        $this->assertSame('amina@gmail.com', $owner->email);
        $this->assertNotNull($owner->email_verified_at);
        $this->assertSame('Amina El Idrissi', $owner->name);

        // The old session went with the empty account; the new one works.
        $this->asDevice($token)->getJson('/api/auth/me')->assertUnauthorized();
        $this->asDevice($response->json('token'))->getJson('/api/candidate/profile')->assertOk();
    }

    public function test_a_google_account_with_its_own_dossier_cannot_take_a_number_in_use(): void
    {
        $owner = User::factory()->create(['phone' => '+212655555555']);
        $owner->assignRole('User');

        $google = $this->googleAccount();
        CandidateProfileResolver::resolve($google);
        $token = $this->sessionFor($google);

        $this->asDevice($token)->postJson('/api/auth/phone/change', ['phone' => '+212655555555'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('phone');

        $this->assertNotNull(User::find($google->id));
        $this->assertSame('+212655555555', $owner->fresh()->phone);
    }

    public function test_a_verified_account_still_cannot_take_a_real_accounts_number(): void
    {
        User::factory()->create(['phone' => '+212666666666'])->assignRole('User');
        $user = User::factory()->create(['phone' => '+212600000009']);
        $user->assignRole('User');

        $this->asDevice($this->sessionFor($user))
            ->postJson('/api/auth/phone/change', ['phone' => '+212666666666'])
            ->assertStatus(422);
        // Refused before any code was sent.
        $this->assertSame(0, OtpCode::count());
    }

    public function test_an_administrator_impersonating_an_account_without_a_phone_is_let_through(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('Administrator');
        $google = $this->googleAccount();

        $token = $this->actingAs($admin)
            ->postJson("/api/admin/users/{$google->id}/impersonate")
            ->assertOk()
            ->json('token');

        $this->asDevice($token)->getJson('/api/candidate/profile')->assertOk();
    }
}
