<?php

namespace App\Http\Controllers\Appointments;

use App\Domain\Prescription;
use App\Exceptions\ValidationException;
use App\Http\Controllers\Controller;
use App\Validation\Validator;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class PrescriptionStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $consultationId,
    ): JsonResponse {
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        try {
            $input = (new Validator($request->all()))->validate([
                'medicine_id' => ['required', 'integer', 'range:1,4294967295'],
                'dosage' => ['required', 'max:100'],
                'frequency' => ['required', 'max:100'],
                'duration' => ['required', 'max:60'],
                'quantity_prescribed' => ['required', 'integer', 'range:1,4294967295'],
                'instructions' => ['max:2000'],
            ]);

            $prescriptionId = DB::transaction(function () use (
                $database, $auditLogger, $consultationId, $input, $staffId
            ): int {
                $pdo = $database->connection();

                $consultation = $pdo->prepare(
                    "SELECT c.consultation_id
                     FROM consultations AS c
                     JOIN appointments AS a ON a.appointment_id = c.appointment_id
                     JOIN doctors AS d ON d.doctor_id = a.doctor_id
                     WHERE c.consultation_id = :consultation_id
                       AND d.user_id = :staff_id
                       AND a.status = 'COMPLETED'
                     FOR UPDATE"
                );
                $consultation->execute([
                    'consultation_id' => $consultationId,
                    'staff_id' => $staffId,
                ]);

                $ownedConsultationId = $consultation->fetchColumn();
                abort_if($ownedConsultationId === false, 404, 'Consultation not found.');

                $issuedInvoice = $pdo->prepare(
                    'SELECT 1 FROM invoices
                     WHERE consultation_id = :consultation_id
                       AND issued_at IS NOT NULL'
                );
                $issuedInvoice->execute([
                    'consultation_id' => $ownedConsultationId,
                ]);

                abort_if(
                    $issuedInvoice->fetchColumn() !== false,
                    409,
                    'A prescription cannot be added after the invoice has been issued.'
                );

                $prescription = new Prescription((int) $ownedConsultationId, $input);

                abort_if(
                    $prescription->isDuplicate($pdo),
                    409,
                    'This medicine is already prescribed for this consultation.'
                );

                $id = $prescription->save($pdo);
                $auditLogger->record($staffId, 'PRESCRIPTION_CREATED', 'prescription', $id);

                return $id;
            });
        } catch (ValidationException $error) {
            return response()->json(['message' => $error->getMessage(), 'errors' => $error->errors()], 422);
        }

        return response()->json([
            'message' => 'Prescription recorded.',
            'data' => [
                'prescription_id' => $prescriptionId,
                'consultation_id' => (int) $consultationId,
                'medicine_id' => (int) $input['medicine_id'],
                'quantity_prescribed' => (int) $input['quantity_prescribed'],
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }
}