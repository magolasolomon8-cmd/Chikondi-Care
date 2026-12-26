<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use LogicException;
use PDO;

// Singleton: the whole application shares one Database object.
final class Database
{
    private static ?Database $instance = null;

    // Private, so no other code can create a second one with "new".
    private function __construct()
    {
    }

    private function __clone()
    {
    }

    public function __wakeup(): void
    {
        throw new LogicException('The database connection cannot be unserialised.');
    }

    public static function getInstance(): self
    {
        return self::$instance ??= new self();
    }

    // The PDO connection, configured from .env, used with prepared statements.
    public function connection(): PDO
    {
        return DB::connection()->getPdo();
    }
}