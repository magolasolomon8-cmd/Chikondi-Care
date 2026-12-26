<?php

namespace App\Exceptions;

use Illuminate\Contracts\Debug\ShouldntReport;
use RuntimeException;

// Thrown when a signed-in user is not allowed to do something.
final class AuthorizationException extends RuntimeException implements ShouldntReport
{
}