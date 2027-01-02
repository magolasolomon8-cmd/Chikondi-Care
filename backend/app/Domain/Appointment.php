<?php

namespace App\Domain;

use App\Exceptions\SlotUnavailableException;
use DateTimeImmutable;
use PDO;
use PDOException;

// One 30-minute visit for a patient with a doctor.
final class Appointment
{
    public function __construct(
        private readonly int $patientId,
        private readonly Doctor $doctor,
        private readonly DateTimeImmutable $start,
    ) {
    }

    // Saves the booking, or says why the slot cannot be used. Call inside a transaction.
    public function book(PDO $pdo, int $bookedBy): int
    {
        if ($this->start <= new DateTimeImmutable('now', $this->start->getTimezone())) {
            throw new SlotUnavailableException('Choose a future appointment time.');
        }

        if (!$this->doctor->isAvailableAt($pdo, $this->start)) {
            throw new SlotUnavailableException('Choose a 30-minute slot from the doctor’s available schedule.');
        }

        $insert = $pdo->prepare(
            'INSERT INTO appointments (patient_id, doctor_id, booked_by, appointment_date, start_time)
             VALUES (:patient_id, :doctor_id, :booked_by, :appointment_date, :start_time)'
        );

        try {
            $insert->execute([
                'patient_id' => $this->patientId,
                'doctor_id' => $this->doctor->doctorId(),
                'booked_by' => $bookedBy,
                'appointment_date' => $this->start->format('Y-m-d'),
                'start_time' => $this->start->format('H:i:s'),
            ]);
        } catch (PDOException $error) {
            // 1062: the unique key stopped a double booking.
            if ((int) ($error->errorInfo[1] ?? 0) === 1062) {
                throw new SlotUnavailableException('This slot has already been booked.', 409);
            }

            throw $error;
        }

        return (int) $pdo->lastInsertId();
    }
}