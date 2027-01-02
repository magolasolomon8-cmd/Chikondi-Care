<?php

namespace App\Exceptions;

use Illuminate\Contracts\Debug\ShouldntReport;
use RuntimeException;

// Thrown when an appointment time cannot be booked.
final class SlotUnavailableException extends RuntimeException implements ShouldntReport
{
    public function __construct(string $message, private readonly int $status = 422)
    {
        parent::__construct($message);
    }

    // 409 means someone else already holds the slot.
    public function status(): int
    {
        return $this->status;
    }
}