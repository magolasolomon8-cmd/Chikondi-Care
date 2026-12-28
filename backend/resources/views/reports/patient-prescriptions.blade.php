<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Patient Prescription Record</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #aaa; padding: 7px; text-align: left; }
        th { background-color: #eee; }
    </style>
</head>
<body>
    <h1>ChikondiCare Patient Prescription Record</h1>
    <p>{{ $patient['patient_name'] }} ({{ $patient['patient_number'] }})</p>

    <table>
        <thead>
            <tr>
                <th>Visit date</th>
                <th>Medicine</th>
                <th>Dosage</th>
                <th>Frequency</th>
                <th>Duration</th>
                <th>Quantity</th>
                <th>Instructions</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($prescriptions as $prescription)
                <tr>
                    <td>{{ $prescription['appointment_date'] }}</td>
                    <td>{{ $prescription['medicine_name'] }}</td>
                    <td>{{ $prescription['dosage'] }}</td>
                    <td>{{ $prescription['frequency'] }}</td>
                    <td>{{ $prescription['duration'] }}</td>
                    <td>{{ $prescription['quantity_prescribed'] }}</td>
                    <td>{{ $prescription['instructions'] ?? '—' }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>
</body>
</html>