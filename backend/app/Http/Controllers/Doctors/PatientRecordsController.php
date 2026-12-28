<?php

namespace App\Http\Controllers\Doctors;

use App\Exceptions\AuthorizationException;
use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

// A Doctor views the records of patients they have seen (FR-CON-011).
final class PatientRecordsController extends Controller
{
    // A patient counts as "seen" once they checked in for this doctor.
    private const SEEN = "EXISTS (
        SELECT 1 FROM appointments AS seen
        JOIN doctors AS me ON me.doctor_id = seen.doctor_id
        WHERE seen.patient_id = p.patient_id
          AND me.user_id = :user_id
          AND seen.status IN ('CHECKED_IN', 'COMPLETED')
    )";

    public function __construct(
        private readonly Database $database,
        private readonly AuditLogger $auditLogger,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = $this->database->connection()->prepare(
            'SELECT p.patient_id, p.patient_number, p.full_name, p.date_of_birth, p.gender
             FROM patients AS p
             WHERE ' . self::SEEN . '
             ORDER BY p.full_name'
        );
        $query->execute(['user_id' => $this->userId($request)]);

        return response()
            ->json(['data' => $query->fetchAll(PDO::FETCH_ASSOC)])
            ->header('Cache-Control', 'no-store');
    }

    public function show(Request $request, string $patientId): JsonResponse
    {
        try {
            $patient = $this->findSeenPatient((int) $patientId, $this->userId($request));
        } catch (AuthorizationException $error) {
            return response()->json(['message' => $error->getMessage()], 403);
        }

        $pdo = $this->database->connection();

        $visits = $pdo->prepare(
            'SELECT c.consultation_id, c.consulted_at, c.diagnosis, c.consultation_notes,
                    u.full_name AS doctor_name
             FROM consultations AS c
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             JOIN doctors AS d ON d.doctor_id = a.doctor_id
             JOIN users AS u ON u.user_id = d.user_id
             WHERE a.patient_id = :patient_id
             ORDER BY c.consulted_at DESC'
        );
        $visits->execute(['patient_id' => $patient['patient_id']]);

        $medicines = $pdo->prepare(
            'SELECT rx.consultation_id, m.medicine_name, m.strength, rx.dosage, rx.frequency,
                    rx.duration, rx.quantity_prescribed, rx.instructions
             FROM prescriptions AS rx
             JOIN medicines AS m ON m.medicine_id = rx.medicine_id
             JOIN consultations AS c ON c.consultation_id = rx.consultation_id
             JOIN appointments AS a ON a.appointment_id = c.appointment_id
             WHERE a.patient_id = :patient_id
             ORDER BY rx.prescription_id'
        );
        $medicines->execute(['patient_id' => $patient['patient_id']]);
        $byVisit = [];

        foreach ($medicines->fetchAll(PDO::FETCH_ASSOC) as $medicine) {
            $byVisit[$medicine['consultation_id']][] = $medicine;
        }

        $history = array_map(
            fn (array $visit): array => $visit + ['prescriptions' => $byVisit[$visit['consultation_id']] ?? []],
            $visits->fetchAll(PDO::FETCH_ASSOC),
        );

        // The brief requires access to records and prescriptions to be logged.
        $this->auditLogger->record(
            $this->userId($request),
            'PATIENT_RECORD_VIEWED',
            'patient',
            (int) $patient['patient_id'],
        );

        return response()
            ->json(['data' => ['patient' => $patient, 'visits' => $history]])
            ->header('Cache-Control', 'no-store');
    }

    private function findSeenPatient(int $patientId, int $userId): array
    {
        $query = $this->database->connection()->prepare(
            'SELECT p.patient_id, p.patient_number, p.full_name, p.date_of_birth, p.gender
             FROM patients AS p
             WHERE p.patient_id = :patient_id AND ' . self::SEEN
        );
        $query->execute(['patient_id' => $patientId, 'user_id' => $userId]);
        $patient = $query->fetch(PDO::FETCH_ASSOC);

        if ($patient === false) {
            throw new AuthorizationException('You can only view patients you have seen.');
        }

        return $patient;
    }

    private function userId(Request $request): int
    {
        return (int) $request->attributes->get('staff_account')['user_id'];
    }
}