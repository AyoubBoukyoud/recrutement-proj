<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A further Google account that signs in to `user` (see the migration). */
class UserGoogleIdentity extends Model
{
    protected $fillable = ['google_id', 'email'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
