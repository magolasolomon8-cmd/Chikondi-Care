<?php

namespace App\Http\Controllers\Patients;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDO;

final class PatientIndexController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $input = $request->validate([
            'patient_number' => ['sometimes', 'required', 'string', 'max:30'],
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'date_of_birth' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'page' => ['sometimes', 'required', 'integer', 'between:1,10000'],
            'per_page' => ['sometimes', 'required', 'integer', 'in:10,20,50'],
        ]);

        $conditions = [];
        $parameters = [];

        if (isset($input['patient_number'])) {
            $conditions[] = 'patient_number = :patient_number';
            $parameters['patient_number'] = $input['patient_number'];
        }

        if (isset($input['name'])) {
            $conditions[] = 'LOCATE(:name, full_name) > 0';
            $parameters['name'] = $input['name'];
        }

        if (isset($input['date_of_birth'])) {
            $conditions[] = 'date_of_birth = :date_of_birth';
            $parameters['date_of_birth'] = $input['date_of_birth'];
        }

        if ($conditions === []) {
            throw ValidationException::withMessages([
                'search' => 'Enter a patient number, name, or date of birth.',
            ]);
        }

        $page = (int) ($input['page'] ?? 1);
        $pageSize = (int) ($input['per_page'] ?? 20);
        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        $result = DB::transaction(function () use (
            $database, $auditLogger, $conditions, $parameters, $page, $pageSize, $actorId
        ): array {
            $sql = 'SELECT patient_id, patient_number, full_name, date_of_birth
                    FROM patients
                    WHERE ' . implode(' AND ', $conditions) . '
                    ORDER BY full_name, patient_id
                    LIMIT :limit OFFSET :offset';

            $statement = $database->connection()->prepare($sql);

            foreach ($parameters as $name => $value) {
                $statement->bindValue(':' . $name, $value, PDO::PARAM_STR);
            }

            $statement->bindValue(':limit', $pageSize + 1, PDO::PARAM_INT);
            $statement->bindValue(':offset', ($page - 1) * $pageSize, PDO::PARAM_INT);
            $statement->execute();

            $patients = $statement->fetchAll(PDO::FETCH_ASSOC);
            $visiblePatients = array_slice($patients, 0, $pageSize);

            foreach ($visiblePatients as $patient) {
                $auditLogger->record(
                    $actorId,
                    'PATIENT_SEARCH_VIEWED',
                    'patient',
                    (int) $patient['patient_id'],
                );
            }

            return [
                'data' => $visiblePatients,
                'page' => $page,
                'has_more' => count($patients) > $pageSize,
            ];
        });

        return response()->json($result)->header('Cache-Control', 'no-store');
    }
}