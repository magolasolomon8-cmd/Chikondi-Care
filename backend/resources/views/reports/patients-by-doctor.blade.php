<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Patients by Doctor</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #aaa; padding: 7px; text-align: left; }
        th { background-color: #eee; }
    </style>
</head>
<body>
    <h1>ChikondiCare Patients by Doctor</h1>
    <p>Doctor {{ $doctorNumber }}</p>

    <table>
        <thead>
            <tr>
                <th>Patient number</th>
                <th>Patient name</th>
                <th>Completed visits</th>
                <th>Last completed visit</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($patients as $patient)
                <tr>
                    <td>{{ $patient['patient_number'] }}</td>
                    <td>{{ $patient['full_name'] }}</td>
                    <td>{{ $patient['completed_visits'] }}</td>
                    <td>{{ $patient['last_visit_date'] }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="4">No patients with completed visits for this doctor.</td>
                </tr>
            @endforelse
        </tbody>
    </table>
</body>
</html>