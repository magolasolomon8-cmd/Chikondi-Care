<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>ChikondiCare Payment Receipt</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; color: #172b26; margin: 36px; }
        h1 { margin-bottom: 4px; }
        h2 { margin-top: 0; color: #17664e; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 9px 0; border-bottom: 1px solid #dce7e3; }
        th { text-align: left; width: 36%; }
        .total { font-size: 18px; font-weight: bold; margin-top: 24px; }
    </style>
</head>
<body>
    <h1>ChikondiCare</h1>
    <h2>Payment receipt</h2>

    <table>
        <tr><th>Receipt number</th><td>{{ $receipt['receipt_number'] }}</td></tr>
        <tr><th>Invoice number</th><td>{{ $receipt['invoice_number'] }}</td></tr>
        <tr><th>Patient name</th><td>{{ $receipt['full_name'] }}</td></tr>
        <tr><th>Patient number</th><td>{{ $receipt['patient_number'] }}</td></tr>
        <tr><th>Payment method</th><td>{{ $receipt['payment_method'] }}</td></tr>
        <tr><th>Paid at</th><td>{{ $receipt['paid_at'] }}</td></tr>
    </table>

    <p class="total">Amount paid: MWK {{ $receipt['amount_paid'] }}</p>
</body>
</html>