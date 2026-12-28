<?php

namespace App\Domain;

use PDO;

// Can only be booked inside a scheduled visit.
final class VisitingDoctor extends Doctor
{
    protected function worksOn(PDO $pdo, string $date): bool
    {
        $query = $pdo->prepare(
            'SELECT 1
             FROM visiting_doctor_schedules
             WHERE doctor_id = :doctor_id
               AND :visit_date BETWEEN start_date AND end_date
             LIMIT 1'
        );
        $query->execute(['doctor_id' => $this->doctorId(), 'visit_date' => $date]);

        return $query->fetchColumn() !== false;
    }
}