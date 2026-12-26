<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>ChikondiCare staff login test</title>
</head>
<body>
    <h1>Staff login test</h1>

    <form method="POST" action="{{ url('/staff/login') }}">
        @csrf

        <label for="username">Username</label>
        <input id="username" name="username" autocomplete="username" required>

        <label for="password">Password</label>
        <input id="password" name="password" type="password"
               autocomplete="current-password" required>

        <button type="submit">Sign in</button>
    </form>
</body>
</html>