<?php

namespace App\Domain;

// Prepares invoices and gives out medicine.
final class Pharmacist extends User
{
    public function roleCode(): string
    {
        return 'PHARMACIST';
    }
}