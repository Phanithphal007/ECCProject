<?php
/**
 * Example Database & Service Credentials File
 * Copy this file to `credentials.local.php` and fill in your InfinityFree database and Cloudinary credentials.
 * DO NOT commit `credentials.local.php` with real production passwords to public repositories.
 */

return [
    // Database Configuration
      // MySQL Database
    'host' => 'sql102.infinityfree.com',
    'port' => 3306,
    'database' => 'if0_43399472_edumanage_db',
    'username' => 'if0_43399472',
    'password' => '4Z4tKz4Pfe6Iky',
    'charset' => 'utf8mb4',

    // Cloudinary Media Configuration (Student Profile Photographs)
    // Cloud Name is public; API Key and API Secret must remain server-side only.
    'cloudinary_cloud_name' => 'myh5lrg3',
    'cloudinary_api_key' => '855219766996544',       // Configured in server environment or credentials.local.php
    'cloudinary_api_secret' => 'ERl4gpUpo61yij4jfgbYnXlNkLM',    // Configured privately by project owner
    'cloudinary_folder' => 'ecc_students',
];
