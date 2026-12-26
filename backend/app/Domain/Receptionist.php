<?php

namespace App\Domain;

// Books and cancels appointments.
final class Receptionist extends User
{
    public function roleCode(): string
    {
        return 'RECEPTIONIST';
    }
}