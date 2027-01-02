<?php

namespace App\Http\Controllers\Appointments;

use App\Domain\Appointment;
use App\Domain\Doctor;
use App\Exceptions\SlotUnavailableException;
use App\Exceptions\ValidationException;
use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Support\Database;
use App\Validation\Validator;
use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class AppointmentStoreController extends Controller
{
    private const RULES = [
        'patient_id' => ['required', 'integer', 'range:1,4294967295'],
        'doctor_id' => ['required', 'integer', 'range:1,4294967295'],
        'appointment_date' => ['required', 'date', 'not_past'],
        'start_time' => ['required', 'regex:/\A([01]\d|2[0-3]):[0-5]\d\z/'],
    ];

    public function __invoke(
        Request $request,
        Database $database,
        AuditLogger $auditLogger,
    ): JsonResponse {
        $actorId = (int) $request->attributes->get('staff_account')['user_id'];

        try {
            $input = (new Validator($request->all()))->validate(self::RULES);
            $patientId = (int) $input['patient_id'];
            $doctorId = (int) $input['doctor_id'];
            $start = new DateTimeImmutable(
                $input['appointment_date'] . ' ' . $input['start_time'],
                new DateTimeZone('Africa/Blantyre'),
            );

            $appointmentId = DB::transaction(function () use (
                $database, $auditLogger, $patientId, $doctorId, $start, $actorId
            ): int {
                $pdo = $database->connection();

                $doctor = Doctor::findActive($pdo, $doctorId);
                abort_if($doctor === null, 404, 'Active doctor not found.');

                $patient = $pdo->prepare('SELECT 1 FROM patients WHERE patient_id = :patient_id');
                $patient->execute(['patient_id' => $patientId]);
                abort_if($patient->fetchColumn() === false, 404, 'Patient not found.');

                $id = (new Appointment($patientId, $doctor, $start))->book($pdo, $actorId);
                $auditLogger->record($actorId, 'APPOINTMENT_BOOKED', 'appointment', $id);

                return $id;
            });
        } catch (ValidationException $error) {
            return response()->json(['message' => $error->getMessage(), 'errors' => $error->errors()], 422);
        } catch (SlotUnavailableException $error) {
            $body = ['message' => $error->getMessage()];

            if ($error->status() === 422) {
                $body['errors'] = ['start_time' => [$error->getMessage()]];
            }

            return response()->json($body, $error->status());
        }

        return response()->json([
            'message' => 'Appointment booked.',
            'data' => [
                'appointment_id' => $appointmentId,
                'patient_id' => $patientId,
                'doctor_id' => $doctorId,
                'appointment_date' => $input['appointment_date'],
                'start_time' => $input['start_time'],
                'status' => 'BOOKED',
            ],
        ], 201)->header('Cache-Control', 'no-store');
    }
}