<h1>Staff sign-out test</h1>

<form method="POST" action="{{ url('/staff/logout') }}">
    @csrf
    <button type="submit">Sign out</button>
</form>