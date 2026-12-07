<?php
/**
 * ECC EduManage — Production Credentials Template
 *
 * Instructions:
 * 1. Copy this file to `credentials.local.php` in `backend/config/`
 * 2. Fill in your InfinityFree MariaDB credentials and Cloudinary API secret
 * 3. Never commit `credentials.local.php` to public Git repositories
 */

declare(strict_types=1);

return [
    // --------------------------------------------------------------------------
    // MariaDB Database Configuration (InfinityFree Shared Hosting)
    // --------------------------------------------------------------------------
    'host'     => 'sql102.infinityfree.com',
    'port'     => 3306,
    'database' => 'if0_43399472_edumanage_db',
    'username' => 'if0_43399472',
    'password' => 'YOUR_INFINITYFREE_VPANEL_PASSWORD_HERE',
    'charset'  => 'utf8mb4',

    // --------------------------------------------------------------------------
    // Cloudinary Signed Upload Credentials (Staff Student Photo Uploads)
    // --------------------------------------------------------------------------
    'cloudinary_cloud_name' => 'myh5lrg3',
    'cloudinary_api_key'    => '855219766996544',
    'cloudinary_api_secret' => 'YOUR_CLOUDINARY_API_SECRET_HERE',
    'cloudinary_folder'     => 'ecc_students',
];
