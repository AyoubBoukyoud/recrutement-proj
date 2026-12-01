<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

#[Fillable(['name', 'email', 'phone', 'password', 'status', 'status_reason', 'status_changed_at', 'status_changed_by_id', 'deletion_requested_at'])]
// Internal bookkeeping stays out of every serialised User — this model rides
// along in other people's responses (an offer's employer, an application's
// candidate), not just in the owner's `/auth/me`.
#[Hidden(['password', 'remember_token', 'google_id', 'status_changed_by_id', 'pending_referral_agent_id'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable;

    public function candidateProfile(): HasOne
    {
        return $this->hasOne(CandidateProfile::class);
    }

    /** Google accounts beyond `google_id` that also sign in here. */
    public function googleIdentities(): HasMany
    {
        return $this->hasMany(UserGoogleIdentity::class);
    }

    /**
     * The account a Google `sub` signs in to: its first Google account, or
     * one added later.
     */
    public static function findByGoogleId(string $sub): ?self
    {
        return static::where('google_id', $sub)->first()
            ?? UserGoogleIdentity::where('google_id', $sub)->first()?->user;
    }

    /** A recruiter's ("Company" role) own profile, when the user is a recruiter. */
    public function companyProfile(): HasOne
    {
        return $this->hasOne(CompanyProfile::class);
    }

    /** Candidates this user has shortlisted, when the user is a recruiter. */
    public function shortlist(): HasMany
    {
        return $this->hasMany(RecruiterShortlist::class);
    }

    public function complaints(): HasMany
    {
        return $this->hasMany(Complaint::class);
    }

    /** The billing identity behind this user, when the user is a recruiter (Company role). */
    public function employerProfile(): HasOne
    {
        return $this->hasOne(EmployerProfile::class);
    }

    /** B2C candidate subscriptions — a user may have had several over time (renewed, lapsed, re-subscribed). */
    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    /** Who last changed this account's status, if anyone has. */
    public function statusChangedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'status_changed_by_id');
    }

    public function isBlocked(): bool
    {
        return $this->status === 'blocked';
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'phone_verified_at' => 'datetime',
            'status_changed_at' => 'datetime',
            'deletion_requested_at' => 'datetime',
            'password' => 'hashed',
        ];
    }
}
