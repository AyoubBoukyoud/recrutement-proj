<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class ClientIncidentTest extends TestCase
{
    use RefreshDatabase;

    public function test_reports_are_deduplicated_and_exclude_private_error_contents(): void
    {
        $data = ['event_id' => (string) Str::uuid(), 'platform' => 'web', 'surface' => 'web-root', 'error_name' => 'TypeError', 'message' => 'private candidate content', 'stack' => 'private stack'];
        $this->postJson('/api/client-incidents', $data)->assertStatus(202);
        $this->postJson('/api/client-incidents', $data)->assertStatus(202);
        $this->assertDatabaseCount('client_incidents', 1);
        $stored = (array) DB::table('client_incidents')->first();
        $this->assertArrayNotHasKey('message', $stored);
        $this->assertArrayNotHasKey('stack', $stored);
        $this->postJson('/api/client-incidents', [...$data, 'error_name' => 'contains private text'])->assertUnprocessable();
    }

    public function test_only_an_administrator_can_read_incidents(): void
    {
        $this->seed(RoleSeeder::class);
        $this->getJson('/api/admin/client-incidents')->assertUnauthorized();
        $user = User::factory()->create();
        $user->assignRole('User');
        $this->actingAs($user, 'sanctum')->getJson('/api/admin/client-incidents')->assertForbidden();
        $user->assignRole('Administrator');
        $this->getJson('/api/admin/client-incidents')->assertOk();
    }
}
