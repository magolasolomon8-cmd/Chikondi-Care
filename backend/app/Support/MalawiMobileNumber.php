<?php

namespace App\Support;

final class MalawiMobileNumber
{
    public const RULE = 'regex:/\A(?:0|\+265)(?:88|89|98|99)[0-9]{7}\z/';

    public const MESSAGE =
        'Use 088, 089, 098 or 099 followed by 7 digits. You can replace the first 0 with +265. Leave out spaces and dashes.';
}