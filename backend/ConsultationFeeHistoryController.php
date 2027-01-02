<?php

namespace App\Http\Controllers\Billing;

use App\Http\Controllers\Controller;
use App\Support\Database;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class ConsultationFeeHistoryController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        string $consultationTypeId,
    ): JsonResponse {
        abort_unless(
            preg_match('/\A[1-9][0-9]{0,9}\z/', $consultationTypeId)
                && (int) $consultationTypeId <= 4294967295,
            404,
            'Consultation type not found.'
        );

        $input = $request->validate([
            'page' => ['sometimes', 'required', 'integer', 'between:1,10000'],
        ]);
        $page = (int) ($input['page'] ?? 1);
        $size = 20;
        $zone = new DateTimeZone('Africa/Blantyre');
        $today = (new DateTimeImmutable('now', $zone))->format('Y-m-d');
        $pdo = $database->connection();

        $lookup = $pdo->prepare(
            'SELECT consultation_type_id, type_code, type_name, is_active
             FROM consultation_types WHERE consultation_type_id = :type_id'
        );
        $lookup->execute(['type_id' => (int) $consultationTypeId]);
        $type = $lookup->fetch(PDO::FETCH_ASSOC);
        abort_if($type === false, 404, 'Consultation type not found.');
        $type['consultation_type_id'] = (int) $type['consultation_type_id'];
        $type['is_active'] = (bool) $type['is_active'];

        // Resolve the next start date across all pages of this type's history.
        $statement = $pdo->prepare(
            'SELECT f.fee_setting_id, f.fee_amount, f.effective_from,
                    f.set_by, u.full_name AS set_by_name, f.created_at,
                    (SELECT MIN(n.effective_from)
                     FROM consultation_fee_settings AS n
                     WHERE n.consultation_type_id = f.consultation_type_id
                       AND n.effective_from > f.effective_from) AS next_start
             FROM consultation_fee_settings AS f
             LEFT JOIN users AS u ON u.user_id = f.set_by
             WHERE f.consultation_type_id = :type_id
             ORDER BY f.effective_from DESC, f.fee_setting_id DESC
             LIMIT :limit OFFSET :offset'
        );
        $statement->bindValue(':type_id', (int) $consultationTypeId, PDO::PARAM_INT);
        $statement->bindValue(':limit', $size + 1, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $size, PDO::PARAM_INT);
        $statement->execute();

        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);
        $data = [];
        foreach (array_slice($rows, 0, $size) as $row) {
            $next = $row['next_start'];
            $status = match (true) {
                $row['effective_from'] > $today => 'SCHEDULED',
                $next !== null && $next <= $today => 'PREVIOUS',
                default => 'CURRENT',
            };

            $data[] = [
                'fee_setting_id' => (int) $row['fee_setting_id'],
                'fee_amount' => (string) $row['fee_amount'],
                'effective_from' => $row['effective_from'],
                'effective_to' => $next === null ? null
                    : (new DateTimeImmutable($next, $zone))->modify('-1 day')->format('Y-m-d'),
                'status' => $status,
                'available_for_consultation' => $type['is_active'] && $status === 'CURRENT',
                'set_by' => (int) $row['set_by'],
                'set_by_name' => $row['set_by_name'],
                'created_at' => $row['created_at'],
            ];
        }

        return response()->json([
            'business_date' => $today,
            'currency' => 'MWK',
            'consultation_type' => $type,
            'data' => $data,
            'page' => $page,
            'has_more' => count($rows) > $size,
        ])->header('Cache-Control', 'private, no-store');
    }
}
