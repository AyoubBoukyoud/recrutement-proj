<?php

namespace Database\Seeders;

use App\Models\JobOffer;
use App\Models\RecruitmentCenter;
use App\Models\User;
use Illuminate\Database\Seeder;

/** Only for the isolated SQLite database started by the Playwright runner. */
class EndToEndSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(app()->environment('testing') && str_contains((string) config('database.connections.sqlite.database'), 'recruitment-e2e-'), 403);
        $this->call(RoleSeeder::class);
        foreach ([0, 100] as $offset) {
            foreach (['User', 'Company', 'Administrator'] as $index => $role) {
                $number = str_pad((string) ($offset + $index + 1), 3, '0', STR_PAD_LEFT);
                $user = User::create(['name' => 'E2E '.$role, 'email' => "e2e-{$number}@example.com", 'phone' => '+212600111'.$number, 'phone_verified_at' => now()]);
                $user->assignRole($role);
                if ($role === 'User') {
                    $profile = $user->candidateProfile()->create(['date_of_birth' => '1995-01-01', 'availability_status' => 'immediate', 'first_name' => 'Sara', 'last_name' => 'E2E', 'city' => 'Rabat', 'profession' => 'Technician', 'submitted_at' => now(), 'terms_consent_at' => now(), 'cndp_consent_at' => now(), 'onboarding_completed_at' => now()]);
                    $profile->educations()->create(['level' => 'vocational', 'institution' => 'E2E School']);
                    $profile->languages()->create(['language' => 'de', 'cefr_level' => 'B1', 'self_declared_cefr' => 'B1', 'source' => 'self_declared']);
                } elseif ($role === 'Company') {
                    JobOffer::create(['user_id' => $user->id, 'title' => 'E2E Technician Berlin'.($offset ? ' Mobile' : ''), 'description' => 'A real test offer backed by the isolated API.', 'city' => 'Berlin', 'sector' => 'Industry', 'contract_type' => 'permanent', 'status' => 'published', 'published_at' => now()->subMinute()]);
                } else {
                    RecruitmentCenter::create(['name' => 'E2E Training Centre', 'category' => 'training_center', 'created_by' => $user->id]);
                }
            }
        }
    }
}
