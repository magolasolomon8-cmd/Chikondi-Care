<?php

namespace App\Http\Controllers\Patients;

use App\Domain\Patient;
use App\Exceptions\ValidationException;
use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use App\Validation\Validator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class PatientStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        try {
            $pdo = $database->connection();
            $patient = Patient::register((new Validator($request->all(), $pdo))->validate(Patient::RULES));

            $patientId = DB::transaction(function () use ($pdo, $patient, $auditLogger, $actorId): int {
                $this->ensureActiveDoctor($pdo, $patient->primaryDoctorId());

                $patientId = $patient->save($pdo, $actorId);
                $auditLogger->record($actorId, 'PATIENT_REGISTERED', 'patient', $patientId);

                return $patientId;
            });
        } catch (ValidationException $error) {
            return response()->json([
                'message' => $error->getMessage(),
                'errors' => $error->errors(),
            ], 422);
        }

        return response()->json([
            'message' => 'Patient registered.',
            'data' => [
                'patient_id' => $patientId,
                'patient_number' => $patient->patientNumber(),
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }

    private function ensureActiveDoctor(\PDO $pdo, int $doctorId): void
    {
        $doctor = $pdo->prepare(
            "SELECT d.doctor_id
             FROM doctors AS d
             JOIN users AS u ON u.user_id = d.user_id
             JOIN roles AS r ON r.role_id = u.role_id
             WHERE d.doctor_id = :doctor_id
               AND u.is_active = 1
               AND r.role_code = 'DOCTOR'
             FOR UPDATE"
        );
        $doctor->execute(['doctor_id' => $doctorId]);

        if ($doctor->fetchColumn() === false) {
            throw new ValidationException(['primary_doctor_id' => ['Select an active doctor.']]);
        }
    }
}