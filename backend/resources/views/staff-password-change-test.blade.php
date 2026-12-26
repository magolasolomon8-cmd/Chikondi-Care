<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>ChikondiCare password change test</title>
</head>
<body>
    <h1>Change your temporary password</h1>

   <form method="POST" action="/staff/password/change">
        @csrf

        <p>
            <label for="current_password">Temporary password</label>
            <input id="current_password" name="current_password" type="password"
                   autocomplete="current-password" required>
            @error('current_password')
                <span role="alert">{{ $message }}</span>
            @enderror
        </p>

        <p>
            <label for="password">New password</label>
            <input id="password" name="password" type="password"
                   autocomplete="new-password" minlength="12" required>
            @error('password')
                <span role="alert">{{ $message }}</span>
            @enderror
        </p>

        <p>
            <label for="password_confirmation">Confirm new password</label>
            <input id="password_confirmation" name="password_confirmation"
                   type="password" autocomplete="new-password" required>
        </p>

        <button type="submit">Change password</button>
    </form>
</body>
</html>