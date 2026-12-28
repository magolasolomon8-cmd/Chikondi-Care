<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Daily appointments | {{ $date }}</title>
    <style>
        @page { margin: 32pt; }
        body { font: 9pt "DejaVu Sans", sans-serif; color: #17334d; }
        h1 { font-size: 18pt; margin: 5pt 0; }
        .brand { font-weight: bold; color: #075fbd; font-size: 12pt; }
        .meta { color: #455d70; font-size: 8pt; margin-bottom: 14pt; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        thead { display: table-header-group; }
        tr { page-break-inside: avoid; }
        th, td { text-align: left; padding: 6pt 4pt; vertical-align: top; word-wrap: break-word; }
        th { background: #075fbd; color: white; }
        td { border-bottom: 1px solid #dbe7ef; }
        tr.alt td { background: #f1f8fc; }
        small { color: #486578; }
    </style>
</head>
<body>
    <div class="brand">ChikondiCare</div>
    <h1>Daily appointments &middot; {{ $date }}</h1>
    <div>{{ $scope }}</div>
    <p class="meta">Appointments &middot; {{ count($appointments) }} &nbsp; | &nbsp; Generated {{ $generated }} &middot; Malawi time</p>
    <table>
        <thead>
            <tr>
                <th style="width: 10%">ID</th>
                <th style="width: 11%">Time</th>
                <th style="width: 29%">Patient</th>
                <th style="width: 29%">Doctor</th>
                <th style="width: 21%">Status</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($appointments as $appointment)
                <tr class="{{ $loop->even ? 'alt' : '' }}">
                    <td>{{ $appointment['appointment_id'] }}</td>
                    <td>{{ substr($appointment['start_time'], 0, 5) }}</td>
                    <td>{{ $appointment['patient_name'] }}</td>
                    <td>{{ $appointment['doctor_name'] }}<br><small>{{ $appointment['doctor_number'] }}</small></td>
                    <td>{{ str_replace('_', ' ', $appointment['status']) }}</td>
                </tr>
            @empty
                <tr><td colspan="5">No matching appointments for this date.</td></tr>
            @endforelse
        </tbody>
    </table>
</body>
</html>
