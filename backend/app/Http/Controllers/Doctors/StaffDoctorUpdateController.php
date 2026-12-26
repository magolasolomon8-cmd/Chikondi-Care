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

final class StaffDoctorUpdateController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $doctorId,
    ): JsonResponse {
        $input = $request->validate([
            'doctor_number' => ['required', 'string', 'max:30'],
            'telephone' => ['required', 'string', 'max:30', 'regex:/\A\+?[0-9 ]{7,20}\z/'],
            'consulting_room' => ['required', 'string', 'max:30'],
        ], [
            'telephone.regex' => 'Enter a valid phone number, for example +265 991 234 567.',
        ]);

        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        DB::transaction(function () use ($database, $auditLogger, $input, $actorId, $doctorId): void {
            $pdo = $database->connection();

            $lookup = $pdo->prepare('SELECT 1 FROM doctors WHERE doctor_id = :doctor_id FOR UPDATE');
            $lookup->execute(['doctor_id' => $doctorId]);
            abort_if($lookup->fetchColumn() === false, 404, 'Doctor profile not found.');

            $update = $pdo->prepare(
                'UPDATE doctors
                 SET doctor_number = :doctor_number,
                     telephone = :telephone,
                     consulting_room = :consulting_room
                 WHERE doctor_id = :doctor_id'
            );

            try {
                $update->execute($input + ['doctor_id' => $doctorId]);
            } catch (PDOException $error) {
                if ((int) ($error->errorInfo[1] ?? 0) !== 1062) {
                    throw $error;
                }

                throw ValidationException::withMessages([
                    'doctor_number' => 'This doctor number is already in use.',
                ]);
            }

            if ($update->rowCount() > 0) {
                $auditLogger->record($actorId, 'DOCTOR_PROFILE_UPDATED', 'doctor', (int) $doctorId);
            }
        });

        return response()->json(['message' => 'Doctor details saved.']);
    }
}