<?php

namespace App\Http\Middleware;

use App\Domain\User;
use App\Exceptions\AuthorizationException;
use App\Support\Database;
use Closure;
use Illuminate\Http\Request;
use PDO;
use Symfony\Component\HttpFoundation\Response;

// Runs before every protected page and action, not only when links are hidden.
final class AccessControl
{
    public function __construct(private readonly Database $database)
    {
    }

    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $account = $request->attributes->get('staff_account');

        if ($account === null) {
            return response()->json(['message' => 'Sign in to continue.'], 401);
        }

        $pdo = $this->database->connection();
        $query = $pdo->prepare(
            'SELECT u.user_id, u.full_name, r.role_code, d.doctor_id, d.employment_type
             FROM users AS u
             JOIN roles AS r ON r.role_id = u.role_id
             LEFT JOIN doctors AS d ON d.user_id = u.user_id
             WHERE u.user_id = :user_id'
        );
        $query->execute(['user_id' => (int) $account['user_id']]);
        $row = $query->fetch(PDO::FETCH_ASSOC);

        try {
            if (!$row) {
                throw new AuthorizationException('Permission denied.');
            }

            User::fromRow($row)->authorise($pdo, $permission);
        } catch (AuthorizationException $error) {
            return response()->json(['message' => $error->getMessage()], 403);
        }

        return $next($request);
    }
}