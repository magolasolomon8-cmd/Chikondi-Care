<?php

namespace App\Http\Controllers\Doctors;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class StaffDoctorAvailabilityStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $doctorId,
    ): JsonResponse {
        $input = $request->validate([
            'weekday' => ['required', 'integer', 'between:1,7'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
        ]);

        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        $availabilityId = DB::transaction(function () use (
            $database, $auditLogger, $doctorId, $input, $actorId
        ): int {
            $pdo = $database->connection();

            $doctor = $pdo->prepare(
                'SELECT doctor_id FROM doctors WHERE doctor_id = :doctor_id FOR UPDATE'
            );
            $doctor->execute(['doctor_id' => $doctorId]);

            abort_if($doctor->fetchColumn() === false, 404, 'Doctor profile not found.');

            $window = [
                'doctor_id' => $doctorId,
                'weekday' => (int) $input['weekday'],
                'start_time' => $input['start_time'] . ':00',
                'end_time' => $input['end_time'] . ':00',
            ];

            $overlap = $pdo->prepare(
                'SELECT 1 FROM doctor_availabilities
                 WHERE doctor_id = :doctor_id
                   AND weekday = :weekday
                   AND start_time < :end_time
                   AND end_time > :start_time
                 LIMIT 1'
            );
            $overlap->execute($window);

            if ($overlap->fetchColumn() !== false) {
                throw ValidationException::withMessages([
                    'start_time' => 'This window overlaps existing availability.',
                ]);
            }

            $insert = $pdo->prepare(
                'INSERT INTO doctor_availabilities (
                    doctor_id, weekday, start_time, end_time
                 ) VALUES (
                    :doctor_id, :weekday, :start_time, :end_time
                 )'
            );
            $insert->execute($window);

            $id = (int) $pdo->lastInsertId();
            $auditLogger->record($actorId, 'DOCTOR_AVAILABILITY_CREATED', 'doctor_availability', $id);

            return $id;
        });

        return response()->json([
            'message' => 'Doctor availability created.',
            'data' => [
                'availability_id' => $availabilityId,
                'doctor_id' => (int) $doctorId,
                'weekday' => (int) $input['weekday'],
                'start_time' => $input['start_time'],
                'end_time' => $input['end_time'],
            ],
        ], 201);
    }
}