<?php

namespace Tests\Feature;

use App\Models\Interview;
use App\Models\JobApplication;
use App\Models\JobOffer;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CandidateInterviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_candidates_see_only_their_interviews_without_recruiter_notes_or_feedback(): void
    {
        $this->seed(RoleSeeder::class);
        $recruiter = User::factory()->create();
        $offer = JobOffer::create(['user_id' => $recruiter->id, 'title' => 'Technician', 'description' => 'Role', 'sector' => 'Industry', 'city' => 'Berlin', 'contract_type' => 'permanent']);
        $candidate = null;
        foreach (['Sara', 'Amine'] as $name) {
            $user = User::factory()->create();
            $user->assignRole('User');
            $candidate ??= $user;
            $profile = $user->candidateProfile()->create(['first_name' => $name]);
            $application = JobApplication::create(['candidate_profile_id' => $profile->id, 'job_offer_id' => $offer->id, 'status' => 'interview', 'applied_at' => now(), 'status_changed_at' => now()]);
            Interview::create(['job_application_id' => $application->id, 'scheduled_by_id' => $recruiter->id, 'date' => now()->addDay()->toDateString(), 'start_time' => '10:00', 'end_time' => '10:30', 'type' => 'video', 'notes' => 'Internal recruiter assessment', 'status' => 'scheduled']);
        }
        $this->actingAs($candidate, 'sanctum')->getJson('/api/candidate/interviews')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.offer_title', 'Technician')->assertJsonMissingPath('data.0.notes')->assertJsonMissingPath('data.0.feedback')->assertJsonMissingPath('data.0.scheduled_by_id');
    }
}
