 <!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Visiting Doctor Schedule</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #aaa; padding: 7px; text-align: left; }
        th { background-color: #eee; }
    </style>
</head>
<body>
    <h1>ChikondiCare Visiting Doctor Schedule</h1>
    <p>Report period {{ $from }} to {{ $to }}</p>

    <table>
        <thead>
            <tr>
                <th>Doctor number</th>
                <th>Visit start date</th>
                <th>Visit end date</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($schedules as $schedule)
                <tr>
                    <td>{{ $schedule['doctor_number'] }}</td>
                    <td>{{ $schedule['start_date'] }}</td>
                    <td>{{ $schedule['end_date'] }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="3">No visiting doctor schedules for this period.</td>
                </tr>
            @endforelse
        </tbody>
    </table>
</body>
</html>