<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The "complete your account" modal (App\Services\CandidateOnboarding): the
 * candidate's profile photo, and what the server must remember so the modal
 * is not shown again on another device: that the optional photo step was
 * skipped, and when every step was settled.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('candidate_profiles', function (Blueprint $table) {
            // On the private `local` disk, served through FileAccess like the
            // presentation video.
            $table->string('photo_path')->nullable()->after('presentation_video_path');
            $table->timestamp('photo_skipped_at')->nullable()->after('photo_path');
            $table->timestamp('onboarding_completed_at')->nullable()->after('photo_skipped_at');
        });
    }

    public function down(): void
    {
        Schema::table('candidate_profiles', function (Blueprint $table) {
            $table->dropColumn(['photo_path', 'photo_skipped_at', 'onboarding_completed_at']);
        });
    }
};
