<?php

namespace App\Http\Controllers\Reports;

use App\Http\Controllers\Controller;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDO;

final class RevenueAttendanceReportController extends Controller
{
    public function __invoke(Request $request, Database $database): JsonResponse
    {
        $input = $request->validate([
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        $dates = ['date_from' => $input['from'], 'date_to' => $input['to']];
        $pdo = $database->connection();

        // Use the same payment rows for both daily amounts and the decimal grand total.
        $payments = $pdo->prepare(<<<'SQL'
            SELECT DATE(paid_at) AS business_date,
                   COUNT(*) AS payment_count,
                   SUM(amount_paid) AS total_paid
            FROM payments
            WHERE paid_at >= :date_from
              AND paid_at < DATE_ADD(:date_to, INTERVAL 1 DAY)
            GROUP BY DATE(paid_at) WITH ROLLUP
            SQL);
        $payments->execute($dates);
        $revenue = ['currency' => 'MWK', 'payment_count' => 0, 'total_paid' => '0.00'];
        $dailyRevenue = [];
        while ($row = $payments->fetch(PDO::FETCH_ASSOC)) {
            $amounts = [
                'payment_count' => (int) $row['payment_count'],
                'total_paid' => (string) $row['total_paid'],
            ];
            // The date filter excludes null dates, so only the subtotal has a null date.
            if ($row['business_date'] === null) {
                $revenue = ['currency' => 'MWK'] + $amounts;
            } else {
                $dailyRevenue[$row['business_date']] = ['business_date' => $row['business_date']] + $amounts;
            }
        }
        ksort($dailyRevenue);

        // Keep payments separate so a repeated visit cannot multiply a payment.
        $appointments = $pdo->prepare(<<<'SQL'
            SELECT business_date, category,
                   COUNT(*) AS total_appointments,
                   COUNT(CASE WHEN status = 'BOOKED' THEN 1 END) AS booked,
                   COUNT(CASE WHEN status = 'CHECKED_IN' THEN 1 END) AS checked_in,
                   COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) AS completed,
                   COUNT(CASE WHEN status = 'CANCELLED' THEN 1 END) AS cancelled,
                   COUNT(DISTINCT CASE WHEN status IN ('CHECKED_IN','COMPLETED')
                                       THEN patient_id END) AS daily_patients
            FROM (
                SELECT a.appointment_date AS business_date, a.status,
                       CASE
                           WHEN UPPER(TRIM(p.gender)) = 'FEMALE' THEN 'female'
                           WHEN UPPER(TRIM(p.gender)) = 'MALE' THEN 'male'
                           WHEN UPPER(TRIM(p.gender)) = 'OTHER' THEN 'other'
                           ELSE 'unknown'
                       END AS category,
                       a.patient_id
                FROM appointments AS a
                LEFT JOIN patients AS p ON p.patient_id = a.patient_id
                WHERE a.appointment_date BETWEEN :date_from AND :date_to
            ) AS visits
            GROUP BY business_date, category
            ORDER BY business_date, category
            SQL);
        $appointments->execute($dates);
        $emptyCounts = array_fill_keys(
            ['total_appointments', 'booked', 'checked_in', 'completed', 'cancelled', 'attended'], 0
        );
        $zero = ['female' => 0, 'male' => 0, 'other' => 0, 'unknown' => 0];
        $attendance = $emptyCounts;
        $dailyAppointments = [];
        $daily = [];
        while ($row = $appointments->fetch(PDO::FETCH_ASSOC)) {
            $day = $row['business_date'];
            $row['attended'] = (int) $row['checked_in'] + (int) $row['completed'];
            $dailyAppointments[$day] ??= ['appointment_date' => $day] + $emptyCounts;
            foreach (array_keys($emptyCounts) as $key) {
                $attendance[$key] += (int) $row[$key];
                $dailyAppointments[$day][$key] += (int) $row[$key];
            }
            $daily[$day] ??= ['business_date' => $day, 'visits' => $zero, 'patients' => $zero];
            $daily[$day]['visits'][$row['category']] = $row['attended'];
            $daily[$day]['patients'][$row['category']] = (int) $row['daily_patients'];
        }
        // Share of all appointments in the range, including booked and cancelled.
        $attendance['attendance_rate_percent'] = $attendance['total_appointments'] > 0
            ? round(100 * $attendance['attended'] / $attendance['total_appointments'], 2)
            : null;

        return response()->json([
            'from' => $input['from'],
            'to' => $input['to'],
            'revenue' => $revenue,
            'daily_revenue' => array_values($dailyRevenue),
            'daily_appointments' => array_values($dailyAppointments),
            'attendance' => $attendance,
            'daily_attendance' => array_values($daily),
        ])->header('Cache-Control', 'private, no-store');
    }
}
