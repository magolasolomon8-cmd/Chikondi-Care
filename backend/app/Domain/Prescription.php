<?php

namespace App\Domain;

use App\Exceptions\ValidationException;
use PDO;

// One medicine prescribed during a consultation.
final class Prescription
{
    public function __construct(
        private readonly int $consultationId,
        private readonly array $details,
    ) {
    }

    public function medicineId(): int
    {
        return (int) $this->details['medicine_id'];
    }

    public function quantity(): int
    {
        return (int) $this->details['quantity_prescribed'];
    }

    // True when this consultation already has the same medicine.
    public function isDuplicate(PDO $pdo): bool
    {
        $query = $pdo->prepare(
            'SELECT 1 FROM prescriptions
             WHERE consultation_id = :consultation_id AND medicine_id = :medicine_id
             LIMIT 1'
        );
        $query->execute(['consultation_id' => $this->consultationId, 'medicine_id' => $this->medicineId()]);

        return $query->fetchColumn() !== false;
    }

    public function save(PDO $pdo): int
    {
        if (!Medicine::isActive($pdo, $this->medicineId())) {
            throw new ValidationException(['medicine_id' => ['Select an active medicine from the catalogue.']]);
        }

        $insert = $pdo->prepare(
            'INSERT INTO prescriptions (
                consultation_id, medicine_id, dosage, frequency, duration, quantity_prescribed, instructions
             ) VALUES (
                :consultation_id, :medicine_id, :dosage, :frequency, :duration, :quantity_prescribed, :instructions
             )'
        );
        $insert->execute([
            'consultation_id' => $this->consultationId,
            'medicine_id' => $this->medicineId(),
            'dosage' => $this->details['dosage'],
            'frequency' => $this->details['frequency'],
            'duration' => $this->details['duration'],
            'quantity_prescribed' => $this->quantity(),
            'instructions' => $this->details['instructions'] ?? null,
        ]);

        return (int) $pdo->lastInsertId();
    }
}