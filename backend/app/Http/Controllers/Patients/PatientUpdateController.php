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
use PDO;

// Updates all of a patient's registration details (FR-PAT-015).
final class PatientUpdateController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $patientId,
    ): JsonResponse {
        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        try {
            $pdo = $database->connection();
            $input = (new Validator($request->all(), $pdo))->validate(Patient::RULES);

            DB::transaction(function () use ($pdo, $input, $auditLogger, $patientId, $actorId): void {
                $lookup = $pdo->prepare(
                    'SELECT patient_number, primary_doctor_id
                     FROM patients
                     WHERE patient_id = :patient_id
                     FOR UPDATE'
                );
                $lookup->execute(['patient_id' => $patientId]);
                $current = $lookup->fetch(PDO::FETCH_ASSOC);

                abort_if($current === false, 404, 'Patient not found.');

                $patient = Patient::existing($current['patient_number'], $input);

                // Only a newly chosen doctor has to be active.
                if ($patient->primaryDoctorId() !== (int) $current['primary_doctor_id']) {
                    $doctor = $pdo->prepare(
                        'SELECT 1 FROM doctors AS d
                         JOIN users AS u ON u.user_id = d.user_id
                         WHERE d.doctor_id = :doctor_id AND u.is_active = 1'
                    );
                    $doctor->execute(['doctor_id' => $patient->primaryDoctorId()]);

                    if ($doctor->fetchColumn() === false) {
                        throw new ValidationException(['primary_doctor_id' => ['Select an active doctor.']]);
                    }
                }

                $patient->update($pdo, (int) $patientId);
                $auditLogger->record($actorId, 'PATIENT_UPDATED', 'patient', (int) $patientId);
            });
        } catch (ValidationException $error) {
            return response()->json(['message' => $error->getMessage(), 'errors' => $error->errors()], 422);
        }

        return response()
            ->json(['message' => 'Patient details saved.'])
            ->header('Cache-Control', 'no-store');
    }
}