<?php

namespace App\Domain;

use App\Exceptions\ValidationException;
use PDO;
use PDOException;

// A medicine in the clinic's catalogue.
final class Medicine
{
    public function __construct(private readonly array $details)
    {
    }

    public function code(): string
    {
        return $this->details['medicine_code'];
    }

    public function save(PDO $pdo): int
    {
        $insert = $pdo->prepare(
            'INSERT INTO medicines (medicine_code, medicine_name, strength, dosage_form, dispensing_unit, unit_price)
             VALUES (:medicine_code, :medicine_name, :strength, :dosage_form, :dispensing_unit, :unit_price)'
        );

        try {
            $insert->execute($this->details);
        } catch (PDOException $error) {
            if ((int) ($error->errorInfo[1] ?? 0) !== 1062) {
                throw $error;
            }

            throw new ValidationException(['medicine_code' => ['This medicine code is already in use.']]);
        }

        return (int) $pdo->lastInsertId();
    }

    // Only active medicines may be prescribed.
    public static function isActive(PDO $pdo, int $medicineId): bool
    {
        $query = $pdo->prepare('SELECT 1 FROM medicines WHERE medicine_id = :medicine_id AND is_active = 1');
        $query->execute(['medicine_id' => $medicineId]);

        return $query->fetchColumn() !== false;
    }
}
