<?php

namespace App\Http\Controllers\Pharmacy;

use App\Domain\Medicine;
use App\Exceptions\ValidationException;
use App\Validation\Validator;
use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class MedicineStoreController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $staffId = (int) $request->attributes->get('staff_account')['user_id'];

        try {
            $input = (new Validator($request->all(), $database->connection()))->validate([
                'medicine_code' => ['required', 'max:40', 'unique:medicines,medicine_code'],
                'medicine_name' => ['required', 'max:150'],
                'strength' => ['required', 'max:60'],
                'dosage_form' => ['required', 'max:60'],
                'dispensing_unit' => ['required', 'max:30'],
                'unit_price' => ['required', 'regex:/\A[0-9]{1,10}(\.[0-9]{1,2})?\z/'],
            ]);
            $medicine = new Medicine($input);

            $id = DB::transaction(function () use ($database, $auditLogger, $medicine, $staffId): int {
                $id = $medicine->save($database->connection());
                $auditLogger->record($staffId, 'MEDICINE_CREATED', 'medicine', $id);

                return $id;
            });
        } catch (ValidationException $error) {
            return response()->json(['message' => $error->getMessage(), 'errors' => $error->errors()], 422);
        }

        return response()->json([
            'message' => 'Medicine registered.',
            'data' => [
                'medicine_id' => $id,
                'medicine_code' => $medicine->code(),
            ],
        ], 201)->header('Cache-Control', 'private, no-store');
    }
}