<?php

namespace App\Domain;

use PDO;

// Works every week, so only the weekly hours matter.
final class FullTimeDoctor extends Doctor
{
    protected function worksOn(PDO $pdo, string $date): bool
    {
        return true;
    }
}