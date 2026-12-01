<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

/** Deliberately excludes messages, stacks, URLs, user identity and form contents. */
class ClientIncidentController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'event_id' => ['required', 'uuid'],
            'platform' => ['required', Rule::in(['web', 'ios', 'android'])],
            'surface' => ['required', 'string', 'max:40', 'regex:/^[a-z0-9_-]+$/'],
            'error_name' => ['required', Rule::in(['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError', 'UnknownError'])],
            'build' => ['nullable', 'string', 'max:80', 'regex:/^[a-zA-Z0-9._-]+$/'],
        ]);
        $inserted = DB::table('client_incidents')->insertOrIgnore([...$data, 'created_at' => now()]);
        if ($inserted) {
            Log::error('Client rendering failure', $data);
        }

        return response()->json(['received' => true], 202);
    }

    public function index(): JsonResponse
    {
        return response()->json(DB::table('client_incidents')->orderByDesc('id')->paginate(50));
    }
}
