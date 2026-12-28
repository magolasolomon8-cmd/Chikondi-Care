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
use Illuminate\Validation\ValidationException;
use PDO;

final class ConsultationStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $appointmentId,
    ): JsonResponse {
        $input = $request->validate([
            'consultation_type_id' => ['required', 'integer', 'between:1,4294967295'],
            'diagnosis' => ['required', 'string', 'max:2000'],
            'consultation_notes' => ['required', 'string', 'max:10000'],
        ]);

        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        $consultation = DB::transaction(function () use (
            $database, $auditLogger, $appointmentId, $input, $staffId
        ): array {
            $pdo = $database->connection();

            $lookup = $pdo->prepare(
                'SELECT a.appointment_id, a.status
                 FROM appointments AS a
                 JOIN doctors AS d ON d.doctor_id = a.doctor_id
                 WHERE a.appointment_id = :appointment_id
                   AND d.user_id = :staff_id
                 FOR UPDATE'
            );
            $lookup->execute([
                'appointment_id' => $appointmentId,
                'staff_id' => $staffId,
            ]);
            $appointment = $lookup->fetch(PDO::FETCH_ASSOC);

            abort_if($appointment === false, 404, 'Appointment not found.');
            abort_if(
                $appointment['status'] !== 'CHECKED_IN',
                409,
                'Only a checked-in appointment can have a consultation recorded.'
            );

            $now = new DateTimeImmutable('now', new DateTimeZone('Africa/Blantyre'));
            $consultedAt = $now->format('Y-m-d H:i:s');

            $fee = $pdo->prepare(
                'SELECT f.fee_setting_id
                 FROM consultation_fee_settings AS f
                 JOIN consultation_types AS t
                   ON t.consultation_type_id = f.consultation_type_id
                 WHERE t.consultation_type_id = :consultation_type_id
                   AND t.is_active = 1
                   AND f.effective_from <= :consultation_date
                 ORDER BY f.effective_from DESC
                 LIMIT 1'
            );
            $fee->execute([
                'consultation_type_id' => (int) $input['consultation_type_id'],
                'consultation_date' => $now->format('Y-m-d'),
            ]);
            $feeSettingId = $fee->fetchColumn();

            if ($feeSettingId === false) {
                throw ValidationException::withMessages([
                    'consultation_type_id' => 'Select an active consultation type with a fee in effect.',
                ]);
            }

            $insert = $pdo->prepare(
                'INSERT INTO consultations (
                    appointment_id, fee_setting_id, diagnosis,
                    consultation_notes, consulted_at
                 ) VALUES (
                    :appointment_id, :fee_setting_id, :diagnosis,
                    :consultation_notes, :consulted_at
                 )'
            );
            $insert->execute([
                'appointment_id' => $appointment['appointment_id'],
                'fee_setting_id' => $feeSettingId,
                'diagnosis' => $input['diagnosis'],
                'consultation_notes' => $input['consultation_notes'],
                'consulted_at' => $consultedAt,
            ]);
            $consultationId = (int) $pdo->lastInsertId();

            $complete = $pdo->prepare(
                "UPDATE appointments SET status = 'COMPLETED'
                 WHERE appointment_id = :appointment_id"
            );
            $complete->execute([
                'appointment_id' => $appointment['appointment_id'],
            ]);

            $auditLogger->record(
                $staffId,
                'CONSULTATION_RECORDED',
                'consultation',
                $consultationId,
            );

            return [
                'consultation_id' => $consultationId,
                'appointment_id' => (int) $appointment['appointment_id'],
                'fee_setting_id' => (int) $feeSettingId,
                'appointment_status' => 'COMPLETED',
            ];
        });

        return response()
            ->json(['message' => 'Consultation recorded.', 'data' => $consultation], 201)
            ->header('Cache-Control', 'no-store');
    }
}