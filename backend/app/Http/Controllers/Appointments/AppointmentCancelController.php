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

final class AppointmentCancelController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $appointmentId,
    ): JsonResponse {
        $input = $request->validate([
            'cancellation_reason' => ['required', 'string', 'max:255'],
        ]);

        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        $result = DB::transaction(function () use (
            $database, $auditLogger, $appointmentId, $input, $actorId
        ): array {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                'SELECT status
                 FROM appointments
                 WHERE appointment_id = :appointment_id
                 FOR UPDATE'
            );
            $lookup->execute(['appointment_id' => $appointmentId]);
            $status = $lookup->fetchColumn();

            abort_if($status === false, 404, 'Appointment not found.');
            abort_if($status !== 'BOOKED', 409, 'Only a booked appointment can be cancelled.');

            $cancelledAt = (new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre')))
                ->format('Y-m-d H:i:s');

            $update = $pdo->prepare(
                "UPDATE appointments
                 SET status = 'CANCELLED',
                     cancelled_at = :cancelled_at,
                     cancellation_reason = :cancellation_reason
                 WHERE appointment_id = :appointment_id"
            );
            $update->execute([
                'cancelled_at' => $cancelledAt,
                'cancellation_reason' => $input['cancellation_reason'],
                'appointment_id' => $appointmentId,
            ]);

            $auditLogger->record(
                $actorId,
                'APPOINTMENT_CANCELLED',
                'appointment',
                (int) $appointmentId,
            );

            return [
                'appointment_id' => (int) $appointmentId,
                'status' => 'CANCELLED',
                'cancelled_at' => $cancelledAt,
                'cancellation_reason' => $input['cancellation_reason'],
            ];
        });

        return response()
            ->json(['message' => 'Appointment cancelled.', 'data' => $result])
            ->header('Cache-Control', 'no-store');
    }
}