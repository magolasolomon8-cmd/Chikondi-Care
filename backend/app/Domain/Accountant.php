<?php

namespace App\Domain;

// Takes payments and balances the day.
final class Accountant extends User
{
    public function roleCode(): string
    {
        return 'ACCOUNTANT';
    }
}