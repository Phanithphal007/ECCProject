<?php
/**
 * Migration & Seeder for Courses Table
 * ECC EduManage — Stage 3
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/config/database.php';

try {
    $pdo = Database::getConnection();
    
    // 1. Create table
    $sql = file_get_contents(__DIR__ . '/2026_11_07_create_courses_table.sql');
    $pdo->exec($sql);
    echo "Courses table created or verified.\n";

    // 2. Courses Seed Data
    $courses = [
        [
            'id' => 'CRS-ALPHA',
            'slug' => 'english-alphabet',
            'code' => 'ALP-101',
            'name' => 'English Alphabet & Early Literacy',
            'name_khmer' => 'អក្សរក្រមអង់គ្លេស និងការអានដំបូង',
            'category' => 'Young Learners (Ages 4-6)',
            'level' => 'Beginner / Pre-Starters',
            'duration' => '3 Months (48 Hours)',
            'monthly_price' => 40.00,
            'price_note' => '$40/month (Term discount available)',
            'featured' => 1,
            'rating' => 4.9,
            'enrolled_count' => 84,
            'badge' => 'Popular for Kids',
            'image' => 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800&auto=format&fit=crop&q=80',
            'description' => 'A fun, interactive, phonics-based introductory program designed specifically for young Cambodian children to master letter recognition, letter sounds, handwriting, and foundational vocabulary.',
            'objectives' => json_encode([
                'Master uppercase and lowercase letters A to Z with correct stroke order',
                'Recognize 26 primary letter sounds using multi-sensory songs and motions',
                'Build foundational vocabulary of over 150 everyday objects, animals, and colors',
                'Develop confidence to speak simple greetings and answer basic questions in English'
            ], JSON_UNESCAPED_UNICODE),
            'curriculum' => json_encode([
                ['week' => 'Weeks 1-4', 'topic' => 'Letters A to H: Recognition, sounds, and initial blends'],
                ['week' => 'Weeks 5-8', 'topic' => 'Letters I to P: Tracing, simple CVC words, and interactive storytelling'],
                ['week' => 'Weeks 9-12', 'topic' => 'Letters Q to Z: Full alphabet review, reading sight words, and oral showcase']
            ], JSON_UNESCAPED_UNICODE),
            'suitable_age' => '4 – 6 Years Old',
            'schedule_options' => 'Mon - Wed - Fri or Tue - Thu - Sat (Morning / Afternoon)'
        ],
        [
            'id' => 'CRS-PHONICS',
            'slug' => 'phonics-mastery',
            'code' => 'PHN-201',
            'name' => 'Phonics & Word Building Mastery',
            'name_khmer' => 'ការបញ្ចេញសំឡេង និងការផ្សំអក្សរ',
            'category' => 'Primary Starters (Ages 6-9)',
            'level' => 'Elementary / Starters',
            'duration' => '4 Months (64 Hours)',
            'monthly_price' => 45.00,
            'price_note' => '$45/month (Includes workbook)',
            'featured' => 1,
            'rating' => 4.8,
            'enrolled_count' => 112,
            'badge' => 'Best Seller',
            'image' => 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=800&auto=format&fit=crop&q=80',
            'description' => 'Helps primary students decode unfamiliar words effortlessly using synthetic phonics, short/long vowels, consonant digraphs, and guided decodable storybooks.',
            'objectives' => json_encode([
                'Blend and segment 44 English phonemes accurately',
                'Read short stories with natural intonation and correct pronunciation',
                'Spelling proficiency for 300+ high-frequency elementary words',
                'Transition smoothly into independent reading comprehension'
            ], JSON_UNESCAPED_UNICODE),
            'curriculum' => json_encode([
                ['week' => 'Weeks 1-4', 'topic' => 'Short Vowel Sounds (a, e, i, o, u) & CVC word building'],
                ['week' => 'Weeks 5-8', 'topic' => 'Consonant Blends (bl, cl, st, nd) & Digraphs (sh, ch, th, ph)'],
                ['week' => 'Weeks 9-12', 'topic' => "Long Vowels with silent 'e' and vowel teams (ai, ee, oa)"],
                ['week' => 'Weeks 13-16', 'topic' => 'Decodable reader books, fluency drills, and spelling bee']
            ], JSON_UNESCAPED_UNICODE),
            'suitable_age' => '6 – 9 Years Old',
            'schedule_options' => 'Mon to Fri (1 hour/day) or Weekend Intensives'
        ],
        [
            'id' => 'CRS-BASIC',
            'slug' => 'basic-english',
            'code' => 'ENG-100',
            'name' => 'Basic English for Daily Life',
            'name_khmer' => 'ភាសាអង់គ្លេសមូលដ្ឋានសម្រាប់ជីវិតប្រចាំថ្ងៃ',
            'category' => 'General (Kids & Teens)',
            'level' => 'A1 Elementary',
            'duration' => '6 Months (96 Hours)',
            'monthly_price' => 50.00,
            'price_note' => '$50/month',
            'featured' => 1,
            'rating' => 4.9,
            'enrolled_count' => 135,
            'badge' => 'Foundational',
            'image' => 'https://images.unsplash.com/photo-1577896851231-70ef18881754?w=800&auto=format&fit=crop&q=80',
            'description' => 'Designed to help Cambodian learners develop real-world English communication skills for classroom, travel, making friends, and everyday routines.',
            'objectives' => json_encode([
                'Hold conversations about family, school, hobbies, food, and daily routines',
                'Understand spoken English instructions from native and Khmer teachers',
                'Write grammatically sound paragraphs and short personal diaries',
                'Build a vocabulary base of 600+ essential high-frequency terms'
            ], JSON_UNESCAPED_UNICODE),
            'curriculum' => json_encode([
                ['week' => 'Month 1', 'topic' => 'Self-introductions, greetings, and classroom expressions'],
                ['week' => 'Month 2', 'topic' => 'Talking about family, school, and favorite sports'],
                ['week' => 'Month 3', 'topic' => 'Describing houses, towns, and asking for directions'],
                ['week' => 'Month 4', 'topic' => 'Ordering food, shopping, and telling time'],
                ['week' => 'Month 5', 'topic' => 'Past experiences and weekend activities'],
                ['week' => 'Month 6', 'topic' => 'Future plans, role-play presentation, and term exam']
            ], JSON_UNESCAPED_UNICODE),
            'suitable_age' => '7 – 14 Years Old',
            'schedule_options' => 'Morning (08:00 - 09:30 AM) or Afternoon (02:00 - 03:30 PM)'
        ],
        [
            'id' => 'CRS-GRAMMAR',
            'slug' => 'english-grammar',
            'code' => 'GRM-301',
            'name' => 'English Grammar & Writing Mechanics',
            'name_khmer' => 'វេយ្យាករណ៍ និងរចនាសម្ព័ន្ធសំណេរ',
            'category' => 'Teens & Secondary',
            'level' => 'A2 - B1 Intermediate',
            'duration' => '4 Months (64 Hours)',
            'monthly_price' => 55.00,
            'price_note' => '$55/month',
            'featured' => 0,
            'rating' => 4.7,
            'enrolled_count' => 78,
            'badge' => 'Academic Focus',
            'image' => 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=800&auto=format&fit=crop&q=80',
            'description' => 'Master English tenses, clause structures, sentence mechanics, punctuation, and academic paragraph organization with structured step-by-step guidance.',
            'objectives' => json_encode([
                'Master 12 English verb tenses and apply them accurately in speaking and writing',
                'Eliminate common grammatical errors made by Khmer native speakers',
                'Construct compound and complex sentences with appropriate conjunctions',
                'Write structured narrative, descriptive, and opinion paragraphs'
            ], JSON_UNESCAPED_UNICODE),
            'curriculum' => json_encode([
                ['week' => 'Module 1', 'topic' => 'Parts of speech, noun-verb agreement, and articles (a/an/the)'],
                ['week' => 'Module 2', 'topic' => 'Present, Past, and Future Tenses in deep comparison'],
                ['week' => 'Module 3', 'topic' => 'Modals, Passive Voice, and Conditional Sentences'],
                ['week' => 'Module 4', 'topic' => 'Essay organization, thesis statements, and peer review']
            ], JSON_UNESCAPED_UNICODE),
            'suitable_age' => '11 – 17 Years Old',
            'schedule_options' => 'Mon - Wed - Fri or Tue - Thu (Evening 05:00 - 06:30 PM)'
        ],
        [
            'id' => 'CRS-SPEAKING',
            'slug' => 'conversational-speaking',
            'code' => 'SPK-401',
            'name' => 'Conversational Speaking & Pronunciation',
            'name_khmer' => 'ការសន្ទនា និងការបញ្ចេញសំឡេងច្បាស់',
            'category' => 'Teens & Adults',
            'level' => 'B1 - B2 Upper Intermediate',
            'duration' => '3 Months (48 Hours)',
            'monthly_price' => 60.00,
            'price_note' => '$60/month (Native teacher sessions)',
            'featured' => 1,
            'rating' => 5.0,
            'enrolled_count' => 96,
            'badge' => 'Native Teachers',
            'image' => 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800&auto=format&fit=crop&q=80',
            'description' => 'Interactive conversation labs led by native English instructors to overcome speaking hesitation, perfect word stress and sentence rhythm, and speak fluently in any situation.',
            'objectives' => json_encode([
                'Speak without hesitating or translating in mind from Khmer to English',
                'Perfect English intonation, linking sounds, and reduced forms',
                'Deliver persuasive 3-minute oral presentations with visual slides',
                'Debate contemporary youth topics and lead group discussions'
            ], JSON_UNESCAPED_UNICODE),
            'curriculum' => json_encode([
                ['week' => 'Month 1', 'topic' => 'Breaking speaking barriers: Confidence, idioms, and natural fillers'],
                ['week' => 'Month 2', 'topic' => 'Topic-based discussions: Technology, travel, global cultures, environment'],
                ['week' => 'Month 3', 'topic' => 'Public speaking showcase, impromptu speech, and graduation debate']
            ], JSON_UNESCAPED_UNICODE),
            'suitable_age' => '12+ Years Old & Adults',
            'schedule_options' => 'Mon - Wed - Fri (05:00 - 06:30 PM) or Saturday Full Day'
        ],
        [
            'id' => 'CRS-READWRITE',
            'slug' => 'academic-reading-writing',
            'code' => 'RDW-302',
            'name' => 'Academic Reading & Essay Writing',
            'name_khmer' => 'ការអានបែបវិទ្យាសាស្ត្រ និងការសរសេរតែងសេចក្តី',
            'category' => 'Secondary & High School',
            'level' => 'B1 Intermediate',
            'duration' => '4 Months (64 Hours)',
            'monthly_price' => 55.00,
            'price_note' => '$55/month',
            'featured' => 0,
            'rating' => 4.8,
            'enrolled_count' => 62,
            'badge' => 'School Success',
            'image' => 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&auto=format&fit=crop&q=80',
            'description' => 'Equips students with critical reading techniques (skimming, scanning, inferencing) and structured 5-paragraph academic essay writing frameworks.',
            'objectives' => json_encode([
                'Read complex non-fiction texts and identify main ideas and supporting arguments',
                'Expand academic vocabulary using roots, prefixes, and context clues',
                'Write 5-paragraph essays: cause/effect, compare/contrast, argumentative',
                'Cite sources and avoid plagiarism in academic homework'
            ], JSON_UNESCAPED_UNICODE),
            'curriculum' => json_encode([
                ['week' => 'Unit 1', 'topic' => 'Critical reading comprehension strategies and speed reading'],
                ['week' => 'Unit 2', 'topic' => 'Paragraph architecture and transition signals'],
                ['week' => 'Unit 3', 'topic' => 'Argumentative essays and counter-arguments'],
                ['week' => 'Unit 4', 'topic' => 'Independent research synthesis and portfolio submission']
            ], JSON_UNESCAPED_UNICODE),
            'suitable_age' => '13 – 18 Years Old',
            'schedule_options' => 'Tue - Thu - Sat (03:30 - 05:00 PM)'
        ],
        [
            'id' => 'CRS-IELTS',
            'slug' => 'ielts-preparation',
            'code' => 'IEL-501',
            'name' => 'IELTS & International Exam Prep',
            'name_khmer' => 'ការត្រៀមប្រឡងតេស្តអន្តរជាតិ IELTS',
            'category' => 'High School & University',
            'level' => 'B2 - C1 Advanced',
            'duration' => '4 Months (80 Hours)',
            'monthly_price' => 75.00,
            'price_note' => '$75/month (Includes official mock tests)',
            'featured' => 1,
            'rating' => 4.9,
            'enrolled_count' => 45,
            'badge' => 'High Band Guarantee',
            'image' => 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&auto=format&fit=crop&q=80',
            'description' => 'Intensive exam mastery for all four IELTS modules (Listening, Reading, Writing Task 1 & 2, and Speaking) with real Cambridge exam materials and personalized score analytics.',
            'objectives' => json_encode([
                'Target Band 6.5 to 7.5+ in Academic IELTS',
                'Master Writing Task 1 visual data analysis and Task 2 250-word essays',
                'Develop speaking interview stamina with native examiner mock tests',
                'Proven time-management strategies for 60-minute reading passages'
            ], JSON_UNESCAPED_UNICODE),
            'curriculum' => json_encode([
                ['week' => 'Phase 1', 'topic' => 'Diagnostic test, question types breakdown, and listening tactics'],
                ['week' => 'Phase 2', 'topic' => 'Academic reading scanning speed and Task 1 graph reporting'],
                ['week' => 'Phase 3', 'topic' => 'Task 2 discursive essays and Part 2/3 speaking practice'],
                ['week' => 'Phase 4', 'topic' => '4 full timed simulation exams with one-on-one examiner feedback']
            ], JSON_UNESCAPED_UNICODE),
            'suitable_age' => '15+ Years Old & University Students',
            'schedule_options' => 'Mon - Wed - Fri (06:30 - 08:30 PM) or Weekend Intensive'
        ]
    ];

    $stmt = $pdo->prepare("
        INSERT INTO `courses` (
            id, slug, code, name, name_khmer, category, level, duration,
            monthly_price, price_note, featured, rating, enrolled_count, badge,
            image, description, objectives, curriculum, suitable_age, schedule_options
        ) VALUES (
            :id, :slug, :code, :name, :name_khmer, :category, :level, :duration,
            :monthly_price, :price_note, :featured, :rating, :enrolled_count, :badge,
            :image, :description, :objectives, :curriculum, :suitable_age, :schedule_options
        ) ON DUPLICATE KEY UPDATE
            slug = VALUES(slug),
            code = VALUES(code),
            name = VALUES(name),
            name_khmer = VALUES(name_khmer),
            category = VALUES(category),
            level = VALUES(level),
            duration = VALUES(duration),
            monthly_price = VALUES(monthly_price),
            price_note = VALUES(price_note),
            featured = VALUES(featured),
            rating = VALUES(rating),
            badge = VALUES(badge),
            image = VALUES(image),
            description = VALUES(description),
            objectives = VALUES(objectives),
            curriculum = VALUES(curriculum),
            suitable_age = VALUES(suitable_age),
            schedule_options = VALUES(schedule_options)
    ");

    foreach ($courses as $c) {
        $stmt->execute([
            ':id' => $c['id'],
            ':slug' => $c['slug'],
            ':code' => $c['code'],
            ':name' => $c['name'],
            ':name_khmer' => $c['name_khmer'],
            ':category' => $c['category'],
            ':level' => $c['level'],
            ':duration' => $c['duration'],
            ':monthly_price' => $c['monthly_price'],
            ':price_note' => $c['price_note'],
            ':featured' => $c['featured'],
            ':rating' => $c['rating'],
            ':enrolled_count' => $c['enrolled_count'],
            ':badge' => $c['badge'],
            ':image' => $c['image'],
            ':description' => $c['description'],
            ':objectives' => $c['objectives'],
            ':curriculum' => $c['curriculum'],
            ':suitable_age' => $c['suitable_age'],
            ':schedule_options' => $c['schedule_options']
        ]);
        echo "Seeded course: {$c['id']} - {$c['name']}\n";
    }

    $count = $pdo->query("SELECT COUNT(*) FROM `courses`")->fetchColumn();
    echo "SUCCESS: Courses table has {$count} records in edumanage_db.\n";
} catch (Throwable $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}
