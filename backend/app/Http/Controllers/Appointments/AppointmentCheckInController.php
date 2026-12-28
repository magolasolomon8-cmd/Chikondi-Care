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

final class AppointmentCheckInController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $appointmentId,
    ): JsonResponse {
        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        $result = DB::transaction(function () use (
            $database, $auditLogger, $appointmentId, $actorId
        ): array {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                'SELECT appointment_id, appointment_date, status
                 FROM appointments
                 WHERE appointment_id = :appointment_id
                 FOR UPDATE'
            );
            $lookup->execute(['appointment_id' => $appointmentId]);
            $appointment = $lookup->fetch(PDO::FETCH_ASSOC);

            abort_if($appointment === false, 404, 'Appointment not found.');
            abort_if(
                $appointment['status'] !== 'BOOKED',
                409,
                'Only a booked appointment can be checked in.'
            );

            $now = new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre'));

            abort_if(
                $appointment['appointment_date'] !== $now->format('Y-m-d'),
                409,
                'Only appointments scheduled for today can be checked in.'
            );

            $checkedInAt = $now->format('Y-m-d H:i:s');

            $update = $pdo->prepare(
                "UPDATE appointments
                 SET status = 'CHECKED_IN', checked_in_at = :checked_in_at
                 WHERE appointment_id = :appointment_id"
            );
            $update->execute([
                'checked_in_at' => $checkedInAt,
                'appointment_id' => $appointment['appointment_id'],
            ]);

            $auditLogger->record(
                $actorId,
                'APPOINTMENT_CHECKED_IN',
                'appointment',
                (int) $appointment['appointment_id'],
            );

            return [
                'appointment_id' => (int) $appointment['appointment_id'],
                'status' => 'CHECKED_IN',
                'checked_in_at' => $checkedInAt,
            ];
        });

        return response()
            ->json(['message' => 'Patient checked in.', 'data' => $result])
            ->header('Cache-Control', 'no-store');
    }
}