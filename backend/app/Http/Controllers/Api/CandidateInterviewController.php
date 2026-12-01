<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Interview;
use App\Services\CandidateProfileResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CandidateInterviewController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $profile = CandidateProfileResolver::resolve($request->user());
        $interviews = Interview::whereHas('application', fn ($q) => $q->where('candidate_profile_id', $profile->id))
            ->with('application.offer:id,title')->orderByDesc('date')->paginate(20);
        $interviews->getCollection()->transform(fn ($interview) => [
            'id' => $interview->id,
            'offer_title' => $interview->application?->offer?->title,
            'date' => $interview->date->format('Y-m-d'),
            'start_time' => substr($interview->start_time, 0, 5),
            'end_time' => substr($interview->end_time, 0, 5),
            'type' => $interview->type,
            'location' => $interview->location,
            'status' => $interview->status,
        ]);

        return response()->json($interviews);
    }
}
