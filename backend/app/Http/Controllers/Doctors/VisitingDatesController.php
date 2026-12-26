<?php

namespace App\Http\Controllers\Doctors;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PDO;

final class VisitingDatesController extends Controller
{
    public function __construct(private Database $database, private AuditLogger $audit)
    {
    }

    private function doctor(PDO $pdo, string $doctorId, bool $lock): void
    {
        $sql = "SELECT d.doctor_id FROM doctors d
                JOIN users u ON u.user_id = d.user_id
                JOIN roles r ON r.role_id = u.role_id
                WHERE d.doctor_id = ? AND d.employment_type = 'VISITING'
                  AND u.is_active = 1 AND r.role_code = 'DOCTOR'";
        $query = $pdo->prepare($sql . ($lock ? ' FOR UPDATE' : ''));
        $query->execute([$doctorId]);
        if (!$query->fetchColumn()) {
            $this->reject('Choose an active visiting doctor from the Doctors list.');
        }
    }

    private function reject(string $message): never
    {
        throw ValidationException::withMessages(['visit' => $message]);
    }

    private function dates(PDO $pdo, string $doctorId): array
    {
        $query = $pdo->prepare(
            'SELECT visiting_schedule_id, start_date, end_date FROM visiting_doctor_schedules
             WHERE doctor_id = ? ORDER BY start_date, end_date, visiting_schedule_id'
        );
        $query->execute([$doctorId]);
        return [
            'doctor_id' => (int) $doctorId,
            'today' => now('Africa/Blantyre')->toDateString(),
            'data' => $query->fetchAll(PDO::FETCH_ASSOC),
        ];
    }

    public function index(string $doctorId): JsonResponse
    {
        $pdo = $this->database->connection();
        $this->doctor($pdo, $doctorId, false);
        return response()->json($this->dates($pdo, $doctorId))->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, string $doctorId): JsonResponse
    {
        return $this->change($request, $doctorId, null, false);
    }

    public function update(Request $request, string $doctorId, string $visitId): JsonResponse
    {
        return $this->change($request, $doctorId, $visitId, false);
    }

    public function remove(Request $request, string $doctorId, string $visitId): JsonResponse
    {
        return $this->change($request, $doctorId, $visitId, true);
    }

    private function change(Request $request, string $doctorId, ?string $visitId, bool $remove): JsonResponse
    {
        $rules = $remove ? [] : [
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date'],
        ];
        if ($visitId !== null) {
            $rules['original_start'] = ['required', 'date_format:Y-m-d'];
            $rules['original_end'] = ['required', 'date_format:Y-m-d'];
        }
        $input = $request->validate($rules);
        $actor = (int) $request->attributes->get('staff_account')['user_id'];

        $result = DB::transaction(function () use ($doctorId, $visitId, $remove, $input, $actor) {
            $pdo = $this->database->connection();
            // Take the same lock as appointment booking before reading the schedule.
            $this->doctor($pdo, $doctorId, true);
            $today = now('Africa/Blantyre')->toDateString();
            $old = null;
            if ($visitId !== null) {
                $find = $pdo->prepare('SELECT start_date, end_date FROM visiting_doctor_schedules
                    WHERE doctor_id = ? AND visiting_schedule_id = ? FOR UPDATE');
                $find->execute([$doctorId, $visitId]);
                $old = $find->fetch(PDO::FETCH_ASSOC);
                if (!$old || $old['start_date'] !== $input['original_start'] || $old['end_date'] !== $input['original_end']) {
                    $this->reject('This visit has changed. Refresh the list before trying again.');
                }
                if ($old['end_date'] < $today || ($old['start_date'] < $today &&
                    ($remove || $input['start_date'] !== $old['start_date']))) {
                    $this->reject('Past dates must stay on record. For an ongoing visit, change only the end date.');
                }
            }

            if ($remove) {
                $statement = $pdo->prepare('DELETE FROM visiting_doctor_schedules
                    WHERE doctor_id = ? AND visiting_schedule_id = ?');
                $statement->execute([$doctorId, $visitId]);
                $action = 'REMOVED';
            } else {
                $start = $input['start_date'];
                $end = $input['end_date'];
                if ($end < $today || ($start < $today && $start !== ($old['start_date'] ?? null))) {
                    $this->reject('Choose today or a future date.');
                }
                $check = $pdo->prepare('SELECT 1 FROM visiting_doctor_schedules
                    WHERE doctor_id = ? AND visiting_schedule_id <> ?
                    AND start_date <= ? AND end_date >= ? LIMIT 1');
                $check->execute([$doctorId, $visitId ?? 0, $end, $start]);
                if ($check->fetchColumn()) {
                    $this->reject('These dates overlap another visit. Choose different dates.');
                }
                if ($old) {
                    $pdo->prepare('UPDATE visiting_doctor_schedules SET start_date = ?, end_date = ?
                        WHERE doctor_id = ? AND visiting_schedule_id = ?')
                        ->execute([$start, $end, $doctorId, $visitId]);
                    $action = 'UPDATED';
                } else {
                    $pdo->prepare('INSERT INTO visiting_doctor_schedules (doctor_id, start_date, end_date)
                        VALUES (?, ?, ?)')->execute([$doctorId, $start, $end]);
                    $visitId = $pdo->lastInsertId();
                    $action = 'CREATED';
                }
            }

            if ($old) {
                // Throwing here rolls back the change, including a removal.
                $check = $pdo->prepare("SELECT a.appointment_date FROM appointments a
                    WHERE a.doctor_id = ? AND a.status IN ('BOOKED', 'CHECKED_IN')
                      AND a.appointment_date BETWEEN ? AND ?
                      AND NOT EXISTS (SELECT 1 FROM visiting_doctor_schedules v
                        WHERE v.doctor_id = a.doctor_id AND a.appointment_date BETWEEN v.start_date AND v.end_date)
                    ORDER BY a.appointment_date LIMIT 1");
                $check->execute([$doctorId, max($today, $old['start_date']), $old['end_date']]);
                if ($date = $check->fetchColumn()) {
                    $this->reject("There is an appointment on $date. Keep that date available. No changes were saved.");
                }
            }
            $this->audit->record($actor, 'VISITING_SCHEDULE_' . $action, 'visiting_doctor_schedule', (int) $visitId);
            return $this->dates($pdo, $doctorId) + ['action' => $action];
        }, 3);

        return response()->json($result)->header('Cache-Control', 'private, no-store');
    }
}
