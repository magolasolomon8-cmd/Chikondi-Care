<?php

namespace App\Domain;

// Registers patients and checks them in.
final class Attendant extends User
{
    public function roleCode(): string
    {
        return 'HEALTH_CARE_ATTENDANT';
    }
}