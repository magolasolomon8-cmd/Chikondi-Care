<?php

namespace App\Domain;

use App\Exceptions\ValidationException;
use PDO;

// Full payment of one invoice.
final class Payment
{
    private readonly string $receiptNumber;

    public function __construct(
        private readonly int $invoiceId,
        private readonly string $amountPaid,
        private readonly string $method,
    ) {
        $this->receiptNumber = 'REC-' . strtoupper(bin2hex(random_bytes(12)));
    }

    public function receiptNumber(): string
    {
        return $this->receiptNumber;
    }

    // The database does the money comparison, so no rounding errors can creep in.
    // Returns the invoice total, or null when there is nothing to pay.
    public function checkAmount(PDO $pdo): ?string
    {
        $query = $pdo->prepare(
            'SELECT COALESCE(SUM(quantity * unit_price), 0.00) AS total,
                    COALESCE(SUM(quantity * unit_price), 0.00) > 0 AS payable,
                    COALESCE(SUM(quantity * unit_price), 0.00) = CAST(:amount AS DECIMAL(12, 2)) AS matches
             FROM invoice_items
             WHERE invoice_id = :invoice_id'
        );
        $query->execute(['amount' => $this->amountPaid, 'invoice_id' => $this->invoiceId]);
        $row = $query->fetch(PDO::FETCH_ASSOC);

        if ((int) $row['payable'] !== 1) {
            return null;
        }

        if ((int) $row['matches'] !== 1) {
            throw new ValidationException([
                'amount_paid' => ['Payment must match the invoice total of MWK ' . $row['total'] . '.'],
            ]);
        }

        return (string) $row['total'];
    }

    public function save(PDO $pdo, int $collectedBy): int
    {
        $insert = $pdo->prepare(
            'INSERT INTO payments (invoice_id, receipt_number, amount_paid, payment_method, collected_by)
             VALUES (:invoice_id, :receipt_number, :amount_paid, :payment_method, :collected_by)'
        );
        $insert->execute([
            'invoice_id' => $this->invoiceId,
            'receipt_number' => $this->receiptNumber,
            'amount_paid' => $this->amountPaid,
            'payment_method' => $this->method,
            'collected_by' => $collectedBy,
        ]);

        return (int) $pdo->lastInsertId();
    }
}