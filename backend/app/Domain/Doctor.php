<?php

namespace App\Domain;

use DateTimeImmutable;
use PDO;

// A doctor is a User. Full-time and visiting doctors differ in the days they work.
abstract class Doctor extends User
{
    public function __construct(
        int $userId,
        string $fullName,
        private readonly int $doctorId,
    ) {
        parent::__construct($userId, $fullName);
    }

    // Each kind of doctor answers this in its own way (polymorphism).
    abstract protected function worksOn(PDO $pdo, string $date): bool;

    public function roleCode(): string
    {
        return 'DOCTOR';
    }

    public function doctorId(): int
    {
        return $this->doctorId;
    }

    // An account with no profile yet is treated as visiting, which has no visit dates.
    public static function fromRow(array $row): self
    {
        $class = ($row['employment_type'] ?? null) === 'FULL_TIME'
            ? FullTimeDoctor::class
            : VisitingDoctor::class;

        return new $class((int) $row['user_id'], (string) $row['full_name'], (int) ($row['doctor_id'] ?? 0));
    }

    // Finds an active doctor and locks the row. Call inside a transaction.
    public static function findActive(PDO $pdo, int $doctorId): ?self
    {
        $query = $pdo->prepare(
            "SELECT d.doctor_id, d.employment_type, u.user_id, u.full_name
             FROM doctors AS d
             JOIN users AS u ON u.user_id = d.user_id
             JOIN roles AS r ON r.role_id = u.role_id
             WHERE d.doctor_id = :doctor_id
               AND u.is_active = 1
               AND r.role_code = 'DOCTOR'
             FOR UPDATE"
        );
        $query->execute(['doctor_id' => $doctorId]);
        $row = $query->fetch(PDO::FETCH_ASSOC);

        return $row ? self::fromRow($row) : null;
    }

    // True when a 30-minute slot starting then fits the doctor's weekly hours and working days.
    public function isAvailableAt(PDO $pdo, DateTimeImmutable $start): bool
    {
        $end = $start->modify('+30 minutes');

        $query = $pdo->prepare(
            'SELECT 1
             FROM doctor_availabilities
             WHERE doctor_id = :doctor_id
               AND weekday = :weekday
               AND TIME_TO_SEC(:slot_start) >= TIME_TO_SEC(start_time)
               AND TIME_TO_SEC(:slot_end) <= TIME_TO_SEC(end_time)
               AND MOD(TIME_TO_SEC(:grid_start) - TIME_TO_SEC(start_time), 1800) = 0
             LIMIT 1'
        );
        $query->execute([
            'doctor_id' => $this->doctorId,
            'weekday' => (int) $start->format('N'),
            'slot_start' => $start->format('H:i:s'),
            'slot_end' => $end->format('Y-m-d') === $start->format('Y-m-d') ? $end->format('H:i:s') : '24:00:00',
            'grid_start' => $start->format('H:i:s'),
        ]);

        return $query->fetchColumn() !== false && $this->worksOn($pdo, $start->format('Y-m-d'));
    }
}