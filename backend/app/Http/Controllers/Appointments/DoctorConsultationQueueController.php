<?php

namespace App\Http\Controllers\Appointments;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;

final class DoctorConsultationQueueController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $staffAccount = $request->attributes->get('staff_account');
        $staffId = (int) $staffAccount['user_id'];

        $today = (new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre')))
            ->format('Y-m-d');

        $appointments = DB::transaction(function () use (
            $database, $auditLogger, $staffId, $today
        ): array {
            $statement = $database->connection()->prepare(
                "SELECT a.appointment_id, a.patient_id, p.patient_number,
                        p.full_name, a.start_time, a.checked_in_at, a.status
                 FROM appointments AS a
                 JOIN doctors AS d ON d.doctor_id = a.doctor_id
                 JOIN patients AS p ON p.patient_id = a.patient_id
                 WHERE d.user_id = :staff_id
                   AND a.appointment_date = :appointment_date
                   AND a.status = 'CHECKED_IN'
                 ORDER BY a.checked_in_at, a.appointment_id"
            );

            $statement->execute([
                'staff_id' => $staffId,
                'appointment_date' => $today,
            ]);

            $appointments = $statement->fetchAll(PDO::FETCH_ASSOC);

            foreach ($appointments as $appointment) {
                $auditLogger->record(
                    $staffId,
                    'PATIENT_QUEUE_VIEWED',
                    'patient',
                    (int) $appointment['patient_id'],
                );
            }

            return $appointments;
        });

        return response()->json([
            'date' => $today,
            'data' => $appointments,
        ])->header('Cache-Control', 'no-store');
    }
}