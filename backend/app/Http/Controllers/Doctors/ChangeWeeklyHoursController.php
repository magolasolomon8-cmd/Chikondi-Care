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

final class ChangeWeeklyHoursController extends Controller
{
    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $audit,
        string $doctorId,
        string $availabilityId,
    ): JsonResponse {
        $remove = $request->isMethod('post');
        $input = $request->validate([
            'original' => ['required', 'array:weekday,start_time,end_time'],
            'original.weekday' => ['required', 'integer', 'between:1,7'],
            'original.start_time' => ['required', 'date_format:H:i:s'],
            'original.end_time' => ['required', 'date_format:H:i:s'],
        ] + ($remove ? [] : [
            'weekday' => ['required', 'integer', 'between:1,7'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
        ]));

        $actor = (int) $request->attributes->get('staff_account')['user_id'];
        $key = ['doctor_id' => $doctorId, 'availability_id' => $availabilityId];

        $data = DB::transaction(function () use ($database, $audit, $actor, $key, $input, $remove) {
            $pdo = $database->connection();
            // Booking and adding hours take this same lock first.
            $doctor = $pdo->prepare(
                "SELECT d.doctor_id FROM doctors d
                 JOIN users u ON u.user_id = d.user_id
                 JOIN roles r ON r.role_id = u.role_id
                 WHERE d.doctor_id = ? AND u.is_active = 1 AND r.role_code = 'DOCTOR'
                 FOR UPDATE"
            );
            $doctor->execute([$key['doctor_id']]);
            if (!$doctor->fetchColumn()) {
                throw ValidationException::withMessages(['hours' => 'This doctor is unavailable. Check the Doctors list.']);
            }

            $find = $pdo->prepare(
                'SELECT weekday, start_time, end_time FROM doctor_availabilities
                 WHERE doctor_id = :doctor_id AND availability_id = :availability_id FOR UPDATE'
            );
            $find->execute($key);
            $old = $find->fetch(PDO::FETCH_ASSOC);
            $expected = $input['original'];
            if (!$old || (int) $old['weekday'] !== (int) $expected['weekday']
                || $old['start_time'] !== $expected['start_time'] || $old['end_time'] !== $expected['end_time']) {
                throw ValidationException::withMessages(['stale' => 'These hours have changed. Review the updated list and try again.']);
            }

            $result = ['doctor_id' => (int) $key['doctor_id'], 'availability_id' => (int) $key['availability_id']];
            if ($remove) {
                $pdo->prepare('DELETE FROM doctor_availabilities
                    WHERE doctor_id = :doctor_id AND availability_id = :availability_id')->execute($key);
                $result['removed'] = true;
            } else {
                $next = [
                    'weekday' => (int) $input['weekday'],
                    'start_time' => $input['start_time'] . ':00',
                    'end_time' => $input['end_time'] . ':00',
                ];
                if (self::minutes($next['end_time']) - self::minutes($next['start_time']) < 30) {
                    throw ValidationException::withMessages(['end_time' => 'Allow at least 30 minutes for one appointment.']);
                }
                $overlap = $pdo->prepare(
                    'SELECT 1 FROM doctor_availabilities WHERE doctor_id = :doctor_id
                     AND availability_id <> :availability_id AND weekday = :weekday
                     AND start_time < :end_time AND end_time > :start_time LIMIT 1'
                );
                $overlap->execute($key + $next);
                if ($overlap->fetchColumn()) {
                    throw ValidationException::withMessages(['start_time' => 'These hours overlap another shift.']);
                }
                $pdo->prepare('UPDATE doctor_availabilities
                    SET weekday = :weekday, start_time = :start_time, end_time = :end_time
                    WHERE doctor_id = :doctor_id AND availability_id = :availability_id')->execute($key + $next);
                $result += $next;
            }

            // Roll back if any open visit in the old shift loses its exact slot.
            $conflict = $pdo->prepare(
                "SELECT a.appointment_date, a.start_time FROM appointments a
                 WHERE a.doctor_id = :doctor_id AND a.appointment_date >= :today
                   AND a.status IN ('BOOKED', 'CHECKED_IN')
                   AND WEEKDAY(a.appointment_date) + 1 = :weekday
                   AND a.start_time >= :start_time AND a.start_time < :end_time
                   AND NOT EXISTS (
                       SELECT 1 FROM doctor_availabilities h
                       WHERE h.doctor_id = a.doctor_id AND h.weekday = WEEKDAY(a.appointment_date) + 1
                         AND h.start_time <= a.start_time
                         AND TIME_TO_SEC(h.end_time) >= TIME_TO_SEC(a.start_time) + 1800
                         AND MOD(TIME_TO_SEC(a.start_time) - TIME_TO_SEC(h.start_time), 1800) = 0
                   )
                 ORDER BY a.appointment_date, a.start_time LIMIT 1"
            );
            $conflict->execute($old + [
                'doctor_id' => $key['doctor_id'],
                'today' => now('Africa/Blantyre')->toDateString(),
            ]);
            if ($visit = $conflict->fetch(PDO::FETCH_ASSOC)) {
                throw ValidationException::withMessages(['hours' => sprintf(
                    'An appointment on %s at %s needs these hours. Keep that time available. No changes were saved.',
                    $visit['appointment_date'], substr($visit['start_time'], 0, 5)
                )]);
            }
            $audit->record($actor, $remove ? 'DOCTOR_AVAILABILITY_REMOVED' : 'DOCTOR_AVAILABILITY_UPDATED',
                'doctor_availability', $result['availability_id']);
            return $result;
        }, 3);

        return response()->json(['data' => $data])->header('Cache-Control', 'private, no-store');
    }

    private static function minutes(string $value): int
    {
        return (int) substr($value, 0, 2) * 60 + (int) substr($value, 3, 2);
    }
}
