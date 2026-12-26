<?php

namespace App\Providers;

use App\Support\Database;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Laravel asks the Singleton itself for the shared object.
        $this->app->singleton(Database::class, fn (): Database => Database::getInstance());
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}