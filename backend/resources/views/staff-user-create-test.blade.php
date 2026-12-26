<h1>Create a staff account</h1>

<p id="roles-error" role="alert"></p>

<form method="POST" action="{{ url('/staff/users') }}">
    @csrf

    <p>
        <label for="full_name">Full name</label>
        <input id="full_name" name="full_name" maxlength="150"
               value="{{ old('full_name') }}" required>
        @error('full_name') <span role="alert">{{ $message }}</span> @enderror
    </p>

    <p>
        <label for="username">Username</label>
        <input id="username" name="username" maxlength="80"
               value="{{ old('username') }}" required>
        @error('username') <span role="alert">{{ $message }}</span> @enderror
    </p>

    <p>
        <label for="role_id">Role</label>
        <select id="role_id" name="role_id" required>
            <option value="">Choose a role</option>
        </select>
        @error('role_id') <span role="alert">{{ $message }}</span> @enderror
    </p>

    <p>
        <label for="password">Temporary password</label>
        <input id="password" name="password" type="password"
               autocomplete="new-password" minlength="12" maxlength="72" required>
        @error('password') <span role="alert">{{ $message }}</span> @enderror
    </p>

    <button id="create-staff" type="submit" disabled>Create account</button>
</form>

<script>
    async function loadRoles() {
        const select = document.getElementById('role_id');
        const previousRole = @json(old('role_id'));

        try {
            const response = await fetch('/staff/roles', {
                headers: { Accept: 'application/json' },
            });

            if (!response.ok) {
                throw new Error('Could not load roles.');
            }

            const { data } = await response.json();

            for (const role of data) {
                const option = new Option(role.role_name, role.role_id);
                option.selected = String(role.role_id) === String(previousRole);
                select.add(option);
            }

            document.getElementById('create-staff').disabled = false;
        } catch {
            document.getElementById('roles-error').textContent =
                'Could not load roles. Check your sign-in and reload the page.';
        }
    }

    loadRoles();
</script>