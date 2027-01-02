<?php

namespace App\Domain;

use PDO;

// A registered patient, together with their next of kin.
final class Patient
{
    // The same rules apply when registering and when editing.
    public const RULES = [
        'full_name' => ['required', 'min:2', 'max:150'],
        'date_of_birth' => ['required', 'date', 'not_future'],
        'gender' => ['required', 'in:Male,Female,Other'],
        'residential_address' => ['required', 'max:255'],
        'telephone' => ['required', 'phone'],
        'primary_doctor_id' => ['required', 'integer', 'range:1,4294967295'],
        'next_of_kin.full_name' => ['required', 'min:2', 'max:150'],
        'next_of_kin.relationship' => ['required', 'max:60'],
        'next_of_kin.telephone' => ['required', 'phone'],
    ];

    private function __construct(
        private readonly string $patientNumber,
        private readonly array $details,
    ) {
    }

    // Creates a new patient and issues a unique patient number.
    public static function register(array $validated): self
    {
        return new self('PAT-' . strtoupper(bin2hex(random_bytes(12))), $validated);
    }

    // A patient who is already registered, with new validated details.
    public static function existing(string $patientNumber, array $validated): self
    {
        return new self($patientNumber, $validated);
    }

    public function patientNumber(): string
    {
        return $this->patientNumber;
    }

    public function primaryDoctorId(): int
    {
        return (int) $this->details['primary_doctor_id'];
    }

    // Saves the patient and next of kin. Call inside a transaction.
    public function save(PDO $pdo, int $registeredBy): int
    {
        $patient = $pdo->prepare(
            'INSERT INTO patients (
                patient_number, full_name, date_of_birth, gender,
                residential_address, telephone, primary_doctor_id, registered_by
             ) VALUES (
                :patient_number, :full_name, :date_of_birth, :gender,
                :residential_address, :telephone, :primary_doctor_id, :registered_by
             )'
        );
        $patient->execute([
            'patient_number' => $this->patientNumber,
            'full_name' => $this->details['full_name'],
            'date_of_birth' => $this->details['date_of_birth'],
            'gender' => $this->details['gender'],
            'residential_address' => $this->details['residential_address'],
            'telephone' => $this->details['telephone'],
            'primary_doctor_id' => $this->primaryDoctorId(),
            'registered_by' => $registeredBy,
        ]);

        $patientId = (int) $pdo->lastInsertId();
        $kin = $this->details['next_of_kin'];

        $contact = $pdo->prepare(
            'INSERT INTO patient_next_of_kin (patient_id, full_name, relationship, telephone)
             VALUES (:patient_id, :full_name, :relationship, :telephone)'
        );
        $contact->execute([
            'patient_id' => $patientId,
            'full_name' => $kin['full_name'],
            'relationship' => $kin['relationship'],
            'telephone' => $kin['telephone'],
        ]);

        return $patientId;
    }

    // Saves changed details. The patient number never changes. Call inside a transaction.
    public function update(PDO $pdo, int $patientId): void
    {
        $patient = $pdo->prepare(
            'UPDATE patients
             SET full_name = :full_name, date_of_birth = :date_of_birth, gender = :gender,
                 residential_address = :residential_address, telephone = :telephone,
                 primary_doctor_id = :primary_doctor_id
             WHERE patient_id = :patient_id'
        );
        $patient->execute([
            'full_name' => $this->details['full_name'],
            'date_of_birth' => $this->details['date_of_birth'],
            'gender' => $this->details['gender'],
            'residential_address' => $this->details['residential_address'],
            'telephone' => $this->details['telephone'],
            'primary_doctor_id' => $this->primaryDoctorId(),
            'patient_id' => $patientId,
        ]);

        $contact = $pdo->prepare(
            'INSERT INTO patient_next_of_kin (patient_id, full_name, relationship, telephone)
             VALUES (:patient_id, :full_name, :relationship, :telephone)
             ON DUPLICATE KEY UPDATE
                 full_name = VALUES(full_name),
                 relationship = VALUES(relationship),
                 telephone = VALUES(telephone)'
        );
        $contact->execute(['patient_id' => $patientId] + $this->details['next_of_kin']);
    }
}