<?php

namespace App\Domain;

// Manages staff, doctors, medicines and fees.
final class Administrator extends User
{
    public function roleCode(): string
    {
        return 'ADMINISTRATOR';
    }
}