<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;

final class PharmacyPrescriptionIndexController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $consultationId,
    ): JsonResponse {
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        $prescriptions = DB::transaction(function () use (
            $database, $auditLogger, $consultationId, $staffId
        ): array {
            $pdo = $database->connection();

            $consultation = $pdo->prepare(
                'SELECT consultation_id
                 FROM consultations
                 WHERE consultation_id = :consultation_id'
            );
            $consultation->execute(['consultation_id' => $consultationId]);

            abort_if($consultation->fetchColumn() === false, 404, 'Consultation not found.');

            $statement = $pdo->prepare(
                'SELECT p.prescription_id, p.medicine_id, s.medicine_code,
                        s.medicine_name, s.strength, s.dispensing_unit,
                        p.dosage, p.frequency, p.duration, p.instructions,
                        p.quantity_prescribed, s.quantity_in_stock
                 FROM prescriptions AS p
                 JOIN v_medicine_stock AS s ON s.medicine_id = p.medicine_id
                 WHERE p.consultation_id = :consultation_id
                 ORDER BY p.prescription_id'
            );
            $statement->execute(['consultation_id' => $consultationId]);
            $prescriptions = $statement->fetchAll(PDO::FETCH_ASSOC);

            foreach ($prescriptions as $prescription) {
                $auditLogger->record(
                    $staffId,
                    'PRESCRIPTION_VIEWED',
                    'prescription',
                    (int) $prescription['prescription_id'],
                );
            }

            return $prescriptions;
        });

        return response()->json([
            'consultation_id' => (int) $consultationId,
            'data' => $prescriptions,
        ])->header('Cache-Control', 'no-store');
    }
}