<?php

namespace App\Http\Controllers\Doctors;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDOException;

final class StaffDoctorStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $input = $request->validate([
            'user_id' => ['required', 'integer', 'min:1'],
            'doctor_number' => ['required', 'string', 'max:30'],
            'telephone' => ['required', 'string', 'max:30'],
            'consulting_room' => ['required', 'string', 'max:30'],
            'employment_type' => ['required', 'in:FULL_TIME,VISITING'],
        ]);

        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        $doctorId = DB::transaction(function () use (
            $database, $auditLogger, $input, $actorId
        ): int {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                "SELECT u.user_id
                 FROM users AS u
                 JOIN roles AS r ON r.role_id = u.role_id
                 WHERE u.user_id = :user_id
                   AND u.is_active = 1
                   AND r.role_code = 'DOCTOR'
                 FOR UPDATE"
            );
            $lookup->execute(['user_id' => $input['user_id']]);

            if ($lookup->fetchColumn() === false) {
                throw ValidationException::withMessages([
                    'user_id' => 'Select an active staff account with the Doctor role.',
                ]);
            }

            $insert = $pdo->prepare(
                'INSERT INTO doctors (
                    user_id, doctor_number, telephone, consulting_room, employment_type
                 ) VALUES (
                    :user_id, :doctor_number, :telephone, :consulting_room, :employment_type
                 )'
            );

            try {
                $insert->execute($input);
            } catch (PDOException $exception) {
                if ((int) ($exception->errorInfo[1] ?? 0) === 1062) {
                    throw ValidationException::withMessages([
                        'doctor_profile' => 'This account already has a doctor profile or the doctor number is in use.',
                    ]);
                }

                throw $exception;
            }

            $doctorId = (int) $pdo->lastInsertId();
            $auditLogger->record($actorId, 'DOCTOR_PROFILE_CREATED', 'doctor', $doctorId);

            return $doctorId;
        });

        return response()->json([
            'message' => 'Doctor profile created.',
            'data' => [
                'doctor_id' => $doctorId,
                'user_id' => (int) $input['user_id'],
                'doctor_number' => $input['doctor_number'],
            ],
        ], 201);
    }
}