<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('recruitment_centers', function (Blueprint $table) {
            $table->json('training_settings')->nullable();
        });
        Schema::table('training_center_members', function (Blueprint $table) {
            $table->foreignId('teacher_id')->nullable()->constrained('training_teachers')->nullOnDelete();
            $table->foreignId('student_id')->nullable()->constrained('training_students')->nullOnDelete();
        });
        Schema::create('training_leads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('center_id')->constrained('recruitment_centers')->cascadeOnDelete();
            $table->string('name', 150);
            $table->string('phone', 30)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('status', 20)->default('new');
            $table->text('notes')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
            $table->index(['center_id', 'status']);
        });
        Schema::create('training_attendance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('center_id')->constrained('recruitment_centers')->cascadeOnDelete();
            $table->foreignId('session_id')->constrained('training_sessions')->restrictOnDelete();
            $table->foreignId('student_id')->constrained('training_students')->restrictOnDelete();
            $table->string('status', 15);
            $table->string('note', 500)->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
            $table->unique(['session_id', 'student_id']);
        });
        Schema::create('training_teacher_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('center_id')->constrained('recruitment_centers')->cascadeOnDelete();
            $table->foreignId('teacher_id')->constrained('training_teachers')->restrictOnDelete();
            $table->string('period', 7);
            $table->decimal('amount', 12, 2);
            $table->date('paid_on');
            $table->string('reference', 100);
            $table->string('note', 500)->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['center_id', 'period']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('training_teacher_payments');
        Schema::dropIfExists('training_attendance');
        Schema::dropIfExists('training_leads');
        Schema::table('training_center_members', function (Blueprint $table) {
            $table->dropConstrainedForeignId('teacher_id');
            $table->dropConstrainedForeignId('student_id');
        });
        Schema::table('recruitment_centers', fn (Blueprint $table) => $table->dropColumn('training_settings'));
    }
};
