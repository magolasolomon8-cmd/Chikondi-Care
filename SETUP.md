# ChikondiCare Clinic

PHP (Laravel) + MySQL backend and React frontend for the ChikondiCare assignment.

## Modules

| Member | Module |
|---|---|
| 1 | Sign-in, administration and shared foundation |
| 2 | Patients and appointments |
| 3 | Check-in, consultation and reports |
| 4 | Billing and pharmacy |

The app runs only after all four modules are in the repository.

## You need

XAMPP (PHP 8.2 or newer and MySQL), Composer, Node.js and Git.

## Set up (once)

1. Start MySQL. In phpMyAdmin, signed in as root, import `database/chikondicare.sql`.
2. Edit the password in `database/permissions.sql`, then import it.
3. In the `backend` folder:

       composer install
       copy .env.example .env
       php artisan key:generate

4. In `backend/.env`, set `DB_PASSWORD` to the password from step 2.
5. In the `frontend` folder: `npm install`

PHP extensions needed in `php.ini`: `pdo_mysql`, `gd`, `zip`, `mbstring`.

## Run

Two terminals:

    cd backend   && php artisan serve
    cd frontend  && npm run dev

Open the address shown by `npm run dev`.

## First sign-in

Email `admin@chikondicare.test`, temporary password `ChangeMe-Admin-2026`.
You must change it at once. Then create the other staff accounts and doctor profiles.
