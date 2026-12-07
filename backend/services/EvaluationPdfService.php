<?php

require_once dirname(__DIR__) . '/config/institution.php';

class EvaluationPdfService {
    private string $logoPath;
    private string $bokorFontPath;
    private string $interFontPath;

    public function __construct() {
        $this->logoPath = dirname(__DIR__) . '/assets/images/ecc-logo.png';
        $this->bokorFontPath = dirname(__DIR__) . '/assets/fonts/Bokor-Regular.ttf';
        $this->interFontPath = dirname(__DIR__) . '/assets/fonts/Inter-Regular.ttf';
    }

    /**
     * Generate standalone, print-ready HTML with embedded assets for the official ECC report.
     */
    public function renderEvaluationHtml(array $studentData): string {
        $logoBase64 = '';
        if (file_exists($this->logoPath)) {
            $logoData = file_get_contents($this->logoPath);
            $logoBase64 = 'data:image/png;base64,' . base64_encode($logoData);
        }

        $studentName = htmlspecialchars($studentData['name'] ?? 'KOSAL SOKPISAL');
        $studentKhmerName = htmlspecialchars($studentData['khmerName'] ?? 'កុសល សុខពិសាល');

        // Extract real student profile photograph (strictly excluding cartoon avatars and default SVGs)
        $rawAvatar = trim((string)(
            $studentData['avatar'] ?? 
            $studentData['photo'] ?? 
            $studentData['photoUrl'] ?? 
            $studentData['profilePhoto'] ?? 
            ''
        ));
        $isRealPhoto = (
            !empty($rawAvatar) &&
            !str_contains($rawAvatar, 'dicebear.com') &&
            !str_contains($rawAvatar, 'ui-avatars.com') &&
            !(str_starts_with($rawAvatar, 'data:image/svg+xml') && str_contains($rawAvatar, '%3Crect'))
        );
        $photoUrl = $isRealPhoto ? $rawAvatar : '';

        $resolvedId = trim((string)(
            $studentData['student_id'] ?? 
            $studentData['studentId'] ?? 
            $studentData['student_code'] ?? 
            $studentData['studentCode'] ?? 
            ''
        ));
        if (empty($resolvedId)) {
            $rawId = (string)($studentData['id'] ?? '');
            $legacyMap = [
                'STU-1020' => '201020',
                'STU-1021' => '201021',
                'STU-1022' => '201022',
                'STU-1023' => '201023',
                'STU-1024' => '201024',
                'STU-1025' => '201025',
                'STU-1026' => '201026',
                'STU-1027' => '201027',
                'STU-1028' => '201028',
                'STU-1593' => '104050'
            ];
            if (isset($legacyMap[$rawId])) {
                $resolvedId = $legacyMap[$rawId];
            } else {
                $digits = preg_replace('/\D/', '', $rawId);
                if (strlen($digits) >= 6) {
                    $resolvedId = $digits;
                } elseif (strlen($digits) === 4) {
                    $resolvedId = '20' . $digits;
                } else {
                    $resolvedId = !empty($digits) ? str_pad($digits, 8, '0', STR_PAD_LEFT) : '20260747';
                }
            }
        }
        $studentId = htmlspecialchars($resolvedId);
        $gender = htmlspecialchars($studentData['gender'] ?? 'ប្រុស');
        $reportDate = htmlspecialchars($studentData['reportDate'] ?? '07/09/2026');
        $courseLevel = htmlspecialchars($studentData['courseLevel'] ?? 'សន្ទនាសម្រាប់បឋមទូទៅ');
        $academicYear = htmlspecialchars($studentData['academicYear'] ?? '២០២៦- ២០២៧');
        $termName = htmlspecialchars($studentData['termName'] ?? 'វគ្គទី៖ ខែ បញ្ចប់វគ្គសិក្សា');
        $foreignTeacher = htmlspecialchars($studentData['foreignTeacher'] ?? 'Jaden Grunk');
        $localTeacher = htmlspecialchars($studentData['localTeacher'] ?? 'Teacher Sophea');

        $criteria = $studentData['criteria'] ?? (
            !empty($studentData['items']) ? array_map(function($it, $idx) {
                $khmerNumerals = ['១', '២', '៣', '៤', '៥', '៦'];
                return [
                    'no' => $it['noKhmer'] ?? ($khmerNumerals[$idx] ?? (string)($idx + 1)),
                    'name' => $it['nameKhmer'] ?? ($it['name'] ?? ''),
                    'max' => (float)($it['maxScore'] ?? $it['max'] ?? 0),
                    'score' => isset($it['obtainedScore']) && $it['obtainedScore'] !== null ? (float)$it['obtainedScore'] : (isset($it['score']) && $it['score'] !== null ? (float)$it['score'] : null),
                    'grade' => $it['grade'] ?? null
                ];
            }, $studentData['items'], array_keys($studentData['items'])) : [
                ['no' => '១', 'name' => 'វត្តមាន', 'max' => 10, 'score' => 10, 'grade' => 'A'],
                ['no' => '២', 'name' => 'ការសន្ទនាជាប្រចាំថ្ងៃ', 'max' => 15, 'score' => 13, 'grade' => 'B'],
                ['no' => '៣', 'name' => 'ការសន្ទនាជាប្រចាំសប្តាហ៍', 'max' => 20, 'score' => 18, 'grade' => 'B'],
                ['no' => '៤', 'name' => 'ការធ្វើតេស្តជាមួយបរទេស', 'max' => 30, 'score' => 30, 'grade' => 'A'],
                ['no' => '៥', 'name' => 'ប្រឡងបញ្ចប់', 'max' => 25, 'score' => 25, 'grade' => 'A'],
            ]
        );

        // Process individual grades and overall calculations independently
        $itemCount = count($criteria);
        $enteredCount = 0;
        $totalMax = 0;
        $totalScore = 0;

        $processedCriteria = [];
        foreach ($criteria as $c) {
            $m = (float)($c['max'] ?? 0);
            $totalMax += $m;
            $hasScore = isset($c['score']) && $c['score'] !== null && $c['score'] !== '' && is_numeric($c['score']);
            $scoreVal = $hasScore ? (float)$c['score'] : null;
            $itemGrade = null;

            if ($hasScore) {
                $totalScore += $scoreVal;
                $enteredCount++;
                if ($m > 0) {
                    $pct = ($scoreVal / $m) * 100;
                    if ($pct >= 90) $itemGrade = 'A';
                    elseif ($pct >= 80) $itemGrade = 'B';
                    elseif ($pct >= 70) $itemGrade = 'C';
                    elseif ($pct >= 60) $itemGrade = 'D';
                    else $itemGrade = 'F';
                }
            } elseif (!empty($c['grade']) && $c['grade'] !== '-') {
                $itemGrade = $c['grade'];
            }

            $processedCriteria[] = [
                'no' => $c['no'],
                'name' => $c['name'],
                'max' => $m,
                'score' => $scoreVal,
                'scoreDisplay' => $hasScore ? (string)$scoreVal : '—',
                'grade' => $itemGrade ?: '—',
                'isEntered' => $hasScore
            ];
        }

        $isComplete = ($itemCount > 0 && $enteredCount === $itemCount);
        $overallPercentage = null;
        $finalGrade = '—';
        $isPassed = false;
        $isFailed = false;
        $totalScoreDisplay = '—';

        if ($isComplete && $totalMax > 0) {
            $overallPercentage = ($totalScore / $totalMax) * 100;
            if ($overallPercentage >= 90) $finalGrade = 'A';
            elseif ($overallPercentage >= 80) $finalGrade = 'B';
            elseif ($overallPercentage >= 70) $finalGrade = 'C';
            elseif ($overallPercentage >= 60) $finalGrade = 'D';
            else $finalGrade = 'F';
            $isPassed = $overallPercentage >= 60 && $finalGrade !== 'F';
            $isFailed = !$isPassed;
            $totalScoreDisplay = (string)$totalScore;
        }

        $khmerComments = $studentData['khmerComments'] ?? [
            '- ជាសិស្សសកម្មក្នុងការសិក្សា',
            '- ជាសិស្សមានភាពអត់ធ្មត់លើការសិក្សា',
            '- ជាសិស្សមានការតាំងចិត្តខ្ពស់លើការសិក្សា'
        ];

        $foreignComments = $studentData['foreignComments'] ?? [
            "1. Mr. {$studentName} demonstrates a positive attitude toward learning English.",
            "2. He is encouraged to improve his speaking confidence, vocabulary, pronunciation, through regular practice with {$localTeacher}.",
            "3. With consistent effort and dedication, he can achieve greater progress in English communication."
        ];

        ob_start();
        ?>
        <!DOCTYPE html>
        <html lang="km">
        <head>
            <meta charset="UTF-8">
            <title>ECC Evaluation Report - <?php echo $studentName; ?></title>
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?family=Moul&family=Siemreap&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
            <style>
                @page {
                    size: A4 portrait;
                    margin: 8mm 10mm;
                }
                * {
                    box-sizing: border-box;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                body {
                    margin: 0;
                    padding: 0;
                    background: #ffffff;
                    color: #0f172a;
                    font-family: 'Siemreap', system-ui, sans-serif;
                }
                .font-bokor, .font-khmer, .font-siemreap {
                    font-family: 'Siemreap', system-ui, sans-serif !important;
                }
                .font-english {
                    font-family: 'Inter', Arial, sans-serif !important;
                }
                .report-page {
                    width: 210mm;
                    min-height: 297mm;
                    padding: 12mm 14mm;
                    margin: 0 auto;
                    background: #ffffff;
                    position: relative;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    border: 1.5px solid #000000;
                }
                th, td {
                    border: 1px solid #000000;
                    padding: 5px 8px;
                    font-size: 13px;
                }
                .dotted-line {
                    border-bottom: 1px dotted #64748b;
                    padding-bottom: 3px;
                    margin-bottom: 5px;
                }
            </style>
        </head>
        <body>
            <div class="report-page">
                <!-- TOP GOLD STRIPES -->
                <div style="width: 100%; margin-bottom: 6px;">
                    <div style="width: 100%; height: 1.5px; background: #c58c35;"></div>
                    <div style="width: 100%; height: 2.5px;"></div>
                    <div style="width: 100%; height: 3.5px; background: #c58c35;"></div>
                </div>

                <!-- TOP MOTTO BAR -->
                <div class="font-bokor" style="display: flex; justify-content: space-between; font-size: 13px; color: #0d3b66; font-weight: bold; margin-bottom: 6px;">
                    <span><?php echo OFFICIAL_INSTITUTION_KHMER; ?></span>
                    <span><?php echo OFFICIAL_INSTITUTION_MOTTO_RIGHT; ?></span>
                </div>
                <div style="width: 100%; height: 1px; background: rgba(197, 140, 53, 0.7); margin-bottom: 12px;"></div>

                <!-- ROW 1: COMPLETE INSTITUTION HEADING (FULL WIDTH, NO PHOTO OVERLAP) -->
                <div style="display: flex; align-items: center; justify-content: center; gap: 16px; margin: 6px 0 6px; width: 100%;">
                    <?php if ($logoBase64): ?>
                        <img src="<?php echo $logoBase64; ?>" alt="ECC Logo" style="width: 70px; height: 70px; object-fit: contain; flex-shrink: 0;">
                    <?php endif; ?>
                    <div style="text-align: center; min-width: 0;">
                        <h2 style="font-family: 'Moul', serif; margin: 0; font-size: 17px; font-weight: bold; color: #1e3a8a; line-height: 1.25;">
                            <?php echo OFFICIAL_INSTITUTION_KHMER; ?>
                        </h2>
                        <h3 class="font-english" style="margin: 3px 0 0; font-size: 14px; font-weight: bold; color: #0f172a; line-height: 1.2;">
                            <?php echo OFFICIAL_INSTITUTION_ENGLISH; ?>
                        </h3>
                        <p class="font-english" style="margin: 2px 0 0; font-size: 12px; color: #334155; line-height: 1.2;">
                            <?php echo OFFICIAL_INSTITUTION_DEPT; ?>
                        </p>
                    </div>
                </div>

                <!-- ROW 2: SUBJECT TITLE, ACADEMIC YEAR & RESERVED PHOTO AREA -->
                <div style="display: grid; grid-template-columns: 26mm minmax(0, 1fr) 26mm; column-gap: 8px; align-items: center; width: 100%; margin: 4px 0 8px;">
                    <div style="width: 26mm;"></div>

                    <!-- Column 2 (Center, minmax(0, 1fr)): Course Title & Academic Year -->
                    <div style="text-align: center; padding: 0 4px; min-width: 0;">
                        <div class="font-siemreap" style="font-size: 15px; font-weight: bold; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; color: #c02626;">
                            <span style="white-space: nowrap;">ព្រឹត្តិប័ត្រពិន្ទុសម្រាប់វគ្គសិក្សា ៖</span>
                            <span style="font-weight: bold; color: #c02626; overflow-wrap: break-word;">
                                <?php echo $courseLevel; ?>
                            </span>
                        </div>
                        <div class="font-siemreap" style="font-size: 13px; color: #0284c7; font-weight: bold; margin-top: 4px; overflow-wrap: break-word;">
                            <span>ឆ្នាំសិក្សា៖ <?php echo $academicYear; ?></span>
                        </div>
                    </div>

                    <!-- Column 3 (Right, 26mm): Reserved Student Photograph Area (25mm x 33mm, 3:4 portrait) -->
                    <div style="width: 26mm; display: flex; align-items: center; justify-content: flex-end;">
                        <div style="width: 25mm; height: 33mm; border: 1px solid #cbd5e1; background: #ffffff; overflow: hidden; box-sizing: border-box;">
                            <?php if ($isRealPhoto): ?>
                                <img src="<?php echo htmlspecialchars($photoUrl); ?>" alt="Student Photograph" style="width: 25mm; height: 33mm; object-fit: cover; display: block;" crossorigin="anonymous">
                            <?php else: ?>
                                <div style="width: 25mm; height: 33mm; background: #f8fafc; display: flex; flex-direction: column; align-items: center; justify-content: center; border: 1px dashed #cbd5e1; box-sizing: border-box;">
                                    <span style="font-size: 9px; color: #94a3b8; line-height: 1;">រូបថត</span>
                                    <span style="font-size: 8px; color: #94a3b8; line-height: 1; margin-top: 2px;">3x4</span>
                                </div>
                            <?php endif; ?>
                        </div>
                    </div>
                </div>

                <!-- 1. STUDENT INFORMATION -->
                <div style="margin-bottom: 14px;">
                    <h4 class="font-bokor" style="margin: 0 0 6px; font-size: 14px; color: #0284c7; font-weight: bold;">
                        ១. ព័ត៌មានអំពីសិស្សានុសិស្ស
                    </h4>
                    <div class="font-siemreap" style="font-size: 12.5px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; column-gap: 12px; row-gap: 6px; align-items: baseline;">
                        <!-- Row 1 — Column 1 (Left): Student Name (Khmer) -->
                        <div style="display: flex; align-items: baseline; overflow: hidden; white-space: nowrap;">
                            <span style="flex-shrink: 0;">- សិស្សឈ្មោះ :</span>
                            <strong style="margin-left: 6px; font-size: 13px;"><?php echo $studentKhmerName; ?></strong>
                        </div>

                        <!-- Row 1 — Column 2 (Center): Student Name (English) -->
                        <div class="font-english" style="display: flex; align-items: baseline; font-size: 12px; overflow: hidden; white-space: nowrap;">
                            <span class="font-siemreap" style="flex-shrink: 0;">ជាអក្សរឡាតាំង :</span>
                            <strong style="margin-left: 6px; text-transform: uppercase;"><?php echo strtoupper($studentName); ?></strong>
                        </div>

                        <!-- Row 1 — Column 3 (Right): Student ID -->
                        <div style="display: flex; align-items: baseline; justify-content: flex-end; white-space: nowrap; padding-left: 4px;">
                            <span style="flex-shrink: 0;">អត្តលេខសិស្ស :</span>
                            <strong class="font-english" style="color: #dc2626; font-size: 13px; margin-left: 6px; white-space: nowrap; letter-spacing: 0.5px;"><?php echo $studentId; ?></strong>
                        </div>

                        <!-- Row 2 — Column 1 (Left): Gender -->
                        <div style="display: flex; align-items: baseline; overflow: hidden; white-space: nowrap;">
                            <span style="flex-shrink: 0;">- ភេទ :</span>
                            <strong style="margin-left: 6px;"><?php echo $gender; ?></strong>
                        </div>

                        <!-- Row 2 — Column 2 (Center & Right): Assessment Date -->
                        <div style="display: flex; align-items: baseline; white-space: nowrap; grid-column: 2 / -1;">
                            <span style="flex-shrink: 0;">កាលបរិច្ឆេទចុះឈ្មោះសិក្សា :</span>
                            <span class="font-english" style="font-size: 12px; font-weight: 600; margin-left: 6px;"><?php echo $reportDate; ?></span>
                        </div>
                    </div>
                </div>

                <!-- 2. EVALUATION TABLE -->
                <div style="margin-bottom: 14px;">
                    <h4 class="font-bokor" style="margin: 0 0 6px; font-size: 14px; color: #0284c7; font-weight: bold;">
                        ២. តារាងវាយតម្លៃពិន្ទុ
                    </h4>
                    <table class="font-bokor">
                        <thead>
                            <tr style="background: #ffffff;">
                                <th style="width: 8%; text-align: center;">ល.រ</th>
                                <th style="width: 44%; text-align: center;">បរិយាយការវាយតម្លៃ</th>
                                <th style="width: 16%; text-align: center; color: #991b1b;">ពិន្ទុសរុប</th>
                                <th style="width: 16%; text-align: center; color: #991b1b;">ពិន្ទុទទួលបាន</th>
                                <th style="width: 16%; text-align: center; color: #991b1b;">និទ្ទេស</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php foreach ($processedCriteria as $c): ?>
                                <tr>
                                    <td style="text-align: center; font-weight: bold;"><?php echo $c['no']; ?></td>
                                    <td style="text-align: left;"><?php echo $c['name']; ?></td>
                                    <td style="text-align: center; font-weight: bold; color: #991b1b;"><?php echo $c['max']; ?></td>
                                    <td style="text-align: center; font-weight: bold; color: #991b1b;"><?php echo $c['scoreDisplay']; ?></td>
                                    <td style="text-align: center; font-weight: bold; color: #991b1b;"><?php echo $c['grade']; ?></td>
                                </tr>
                            <?php endforeach; ?>
                            <tr>
                                <td colspan="2" style="text-align: center; font-weight: bold; color: #991b1b;">ពិន្ទុសរុប</td>
                                <td style="text-align: center; font-weight: bold; color: #991b1b;"><?php echo $totalMax; ?></td>
                                <td style="text-align: center; font-weight: bold; color: #991b1b;"><?php echo $totalScoreDisplay; ?></td>
                                <td></td>
                            </tr>
                            <tr>
                                <td colspan="2" style="text-align: center; font-weight: bold; color: #991b1b;">និទ្ទេស</td>
                                <td></td>
                                <td></td>
                                <td style="text-align: center; font-weight: bold; color: #991b1b;"><?php echo $finalGrade; ?></td>
                            </tr>
                        </tbody>
                    </table>

                    <!-- Result checkboxes -->
                    <div class="font-bokor" style="display: flex; justify-content: center; gap: 35px; margin-top: 8px; font-size: 13px; font-weight: bold;">
                        <span>• លទ្ធផល</span>
                        <span>[<?php echo $isPassed ? '✓' : ' '; ?>] ជាប់</span>
                        <span>[<?php echo $isFailed ? '✓' : ' '; ?>] ធ្លាក់</span>
                    </div>
                </div>

                <!-- 3. TEACHER COMMENTS -->
                <div style="margin-bottom: 20px;">
                    <h4 class="font-bokor" style="margin: 0 0 6px; font-size: 14px; color: #0284c7; font-weight: bold;">
                        ៣. មតិយោបល់របស់គ្រូបង្រៀននិងគ្រូបរទេស
                    </h4>

                    <!-- Local Teacher Comments -->
                    <div style="margin-bottom: 8px;">
                        <p class="font-bokor" style="margin: 0 0 4px; font-size: 13px; font-weight: bold; color: #dc2626;">
                            &gt; មតិយោបល់របស់គ្រូបង្រៀន
                        </p>
                        <div class="font-bokor" style="font-size: 12px;">
                            <?php foreach ($khmerComments as $km): ?>
                                <div class="dotted-line"><?php echo $km; ?></div>
                            <?php endforeach; ?>
                        </div>
                    </div>

                    <!-- Foreign Teacher Comments -->
                    <div>
                        <p class="font-bokor" style="margin: 0 0 4px; font-size: 13px; font-weight: bold; color: #dc2626;">
                            &gt; មតិយោបល់របស់គ្រូបរទេស
                        </p>
                        <div class="font-english" style="font-size: 11.5px; font-style: italic;">
                            <?php foreach ($foreignComments as $en): ?>
                                <div class="dotted-line"><?php echo $en; ?></div>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </div>

                <!-- 4. SIGNATURE SECTION -->
                <div style="margin-top: 25px;">
                    <div style="display: flex; justify-content: space-between; text-align: center;">
                        <div style="width: 32%;">
                            <p class="font-bokor" style="margin: 0; font-size: 12.5px; font-weight: bold;">បានឃើញនិងឯកភាព</p>
                            <p class="font-bokor" style="margin: 3px 0 0; font-size: 12.5px; font-weight: bold; color: #dc2626;">ហត្ថលេខាតំណាងព្យាបាល</p>
                            <div style="height: 48px;"></div>
                            <p class="font-english" style="margin: 0; font-size: 11px; color: #64748b;">Date: ......./................/..............</p>
                        </div>
                        <div style="width: 32%;">
                            <p class="font-english" style="margin: 0; font-size: 11px; color: #64748b;">Date: ......./................/..............</p>
                            <p class="font-english" style="margin: 3px 0 0; font-size: 12px; font-weight: bold;">Foreign Teacher's Signature</p>
                            <div style="height: 40px; display: flex; align-items: center; justify-content: center;">
                                <span style="font-family: serif; font-style: italic; color: #312e81; font-size: 16px;">
                                    Jaden Grunk
                                </span>
                            </div>
                        </div>
                        <div style="width: 32%;">
                            <p class="font-bokor" style="margin: 0; font-size: 12px; color: #64748b;">ម.ស.ខ/ ថ្ងៃទី ..... / .......... / ..........</p>
                            <p class="font-bokor" style="margin: 3px 0 0; font-size: 12.5px; font-weight: bold;">ហត្ថលេខាគ្រូបង្រៀន</p>
                            <div style="height: 40px; display: flex; align-items: center; justify-content: center;">
                                <span class="font-bokor" style="font-size: 13px; color: #1e293b; font-weight: bold;">
                                    <?php echo $localTeacher; ?>
                                </span>
                            </div>
                            <p class="font-bokor" style="margin: 0; font-size: 11px; color: #64748b;"><?php echo $localTeacher; ?></p>
                        </div>
                    </div>
                </div>

                <!-- BOTTOM GOLD STRIPES -->
                <div style="width: 100%; margin-top: 25px;">
                    <div style="width: 100%; height: 3.5px; background: #c58c35;"></div>
                    <div style="width: 100%; height: 2.5px;"></div>
                    <div style="width: 100%; height: 1.5px; background: #c58c35;"></div>
                </div>
            </div>
        </body>
        </html>
        <?php
        return ob_get_clean();
    }
}

