<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_incidents', function (Blueprint $table) {
            $table->id();
            $table->uuid('event_id')->unique();
            $table->string('platform', 10);
            $table->string('surface', 40);
            $table->string('error_name', 50);
            $table->string('build', 80)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_incidents');
    }
};
