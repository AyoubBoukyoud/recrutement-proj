<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Extra Google accounts that sign in to an account, beside `users.google_id`
 * (the first one). Added when someone signs in with a second Gmail and then
 * proves the account's phone number: the phone says it is the same person,
 * so that Gmail opens the same account from then on.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_google_identities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // The ID token's `sub`, as in users.google_id.
            $table->string('google_id')->unique();
            $table->string('email')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_google_identities');
    }
};
