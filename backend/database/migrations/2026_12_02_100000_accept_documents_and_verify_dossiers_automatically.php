<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Documents are accepted on upload and a submitted dossier is verified
 * automatically, so neither waits for an administrator any more. Bring the
 * rows already waiting in line with that. Rejected documents stay rejected.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('documents')->where('approval_status', 'pending')->update(['approval_status' => 'approved']);

        if (DB::getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE documents ALTER COLUMN approval_status SET DEFAULT 'approved'");
        }

        DB::table('candidate_profiles')
            ->whereNotNull('submitted_at')
            ->whereNull('verified_at')
            ->update(['verified_at' => DB::raw('submitted_at')]);
    }

    public function down(): void
    {
        // Which rows were promoted here is not recorded; only the default reverts.
        if (DB::getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE documents ALTER COLUMN approval_status SET DEFAULT 'pending'");
        }
    }
};
