<?php

namespace App\Http\Controllers\Pharmacy;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDO;
use PDOException;

final class MedicineUpdateController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
        string $medicineId,
    ): JsonResponse {
        $input = $request->validate([
            'medicine_code' => [
                'sometimes',
                'required',
                'string',
                'max:40',
            ],
            'medicine_name' => [
                'sometimes',
                'required',
                'string',
                'max:150',
            ],
            'strength' => [
                'sometimes',
                'required',
                'string',
                'max:60',
            ],
            'dosage_form' => [
                'sometimes',
                'required',
                'string',
                'max:60',
            ],
            'dispensing_unit' => [
                'sometimes',
                'required',
                'string',
                'max:30',
            ],
            'unit_price' => [
                'sometimes',
                'required',
                'regex:/\A[0-9]{1,10}(?:\.[0-9]{1,2})?\z/',
            ],
            'is_active' => [
                'sometimes',
                'required',
                'boolean',
            ],
        ], [
            'unit_price.regex' =>
                'Enter a valid price with up to two decimal places.',
        ]);

        if (empty($input)) {
            throw ValidationException::withMessages([
                'medicine' => 'Provide at least one detail to update.',
            ]);
        }

        $staffId = (int) $request->attributes
            ->get('staff_account')['user_id'];

        $medicine = DB::transaction(function () use (
            $database,
            $auditLogger,
            $input,
            $medicineId,
            $staffId
        ): array {
            $pdo = $database->connection();

            // Find and lock the medicine record.
            $lookup = $pdo->prepare(
                'SELECT
                    medicine_id,
                    medicine_code,
                    medicine_name,
                    strength,
                    dosage_form,
                    dispensing_unit,
                    unit_price,
                    is_active
                 FROM medicines
                 WHERE medicine_id = :medicine_id
                 FOR UPDATE'
            );

            $lookup->execute([
                'medicine_id' => $medicineId,
            ]);

            $existing = $lookup->fetch(PDO::FETCH_ASSOC);

            abort_if(
                $existing === false,
                404,
                'Medicine not found.'
            );

            // Keep existing values for fields that were not submitted.
            $updated = array_replace($existing, $input);

            $updated['is_active'] = (int) $updated['is_active'];

            $statement = $pdo->prepare(
                'UPDATE medicines
                 SET medicine_code = :medicine_code,
                     medicine_name = :medicine_name,
                     strength = :strength,
                     dosage_form = :dosage_form,
                     dispensing_unit = :dispensing_unit,
                     unit_price = :unit_price,
                     is_active = :is_active
                 WHERE medicine_id = :medicine_id'
            );

            try {
                $statement->execute($updated);
            } catch (PDOException $error) {
                if ((int) ($error->errorInfo[1] ?? 0) !== 1062) {
                    throw $error;
                }

                throw ValidationException::withMessages([
                    'medicine_code' =>
                        'This medicine code is already in use.',
                ]);
            }

            if ($statement->rowCount() > 0) {
                $auditLogger->record(
                    $staffId,
                    'MEDICINE_UPDATED',
                    'medicine',
                    (int) $medicineId
                );
            }

            // Retrieve the saved medicine details.
            $lookup->execute([
                'medicine_id' => $medicineId,
            ]);

            return $lookup->fetch(PDO::FETCH_ASSOC);
        });

        return response()->json([
            'message' => 'Medicine details saved.',
            'data' => $medicine,
        ])->header('Cache-Control', 'private, no-store');
    }
}