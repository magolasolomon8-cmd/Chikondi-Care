<?php

namespace App\Http\Controllers\Patients;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class PatientShowController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $patientId,
    ): JsonResponse {
        $statement = $database->connection()->prepare(
            'SELECT p.patient_id, p.patient_number, p.full_name, p.date_of_birth,
                    p.gender, p.residential_address, p.telephone, p.primary_doctor_id,
                    du.full_name AS doctor_name,
                    k.patient_id AS contact_patient_id,
                    k.full_name AS contact_name,
                    k.relationship AS contact_relationship,
                    k.telephone AS contact_telephone
             FROM patients AS p
             LEFT JOIN doctors AS d ON d.doctor_id = p.primary_doctor_id
             LEFT JOIN users AS du ON du.user_id = d.user_id
             LEFT JOIN patient_next_of_kin AS k ON k.patient_id = p.patient_id
             WHERE p.patient_id = :patient_id'
        );

        $statement->execute(['patient_id' => $patientId]);
        $patient = $statement->fetch(PDO::FETCH_ASSOC);

        abort_if($patient === false, 404, 'Patient not found.');

        $patient['next_of_kin'] = $patient['contact_patient_id'] === null
            ? null
            : [
                'full_name' => $patient['contact_name'],
                'relationship' => $patient['contact_relationship'],
                'telephone' => $patient['contact_telephone'],
            ];

        unset(
            $patient['contact_patient_id'],
            $patient['contact_name'],
            $patient['contact_relationship'],
            $patient['contact_telephone'],
        );

        $actor = $request->attributes->get('staff_account');
        $auditLogger->record(
            (int) $actor['user_id'],
            'PATIENT_VIEWED',
            'patient',
            (int) $patient['patient_id'],
        );

        return response()
            ->json(['data' => $patient])
            ->header('Cache-Control', 'no-store');
    }
}