import { forwardRef } from 'react';
import { ECC_LOGO_BASE64 } from '../../assets/eccLogoBase64';
import { JADEN_GRUNK_SIGNATURE_BASE64 } from '../../assets/jadenGrunkSignatureBase64';
import { getOfficialStudentId } from '../../utils/studentId';
import { OFFICIAL_INSTITUTION } from '../../constants/institution';

/**
 * Dedicated Official ECC Assessment Report PDF Export Template.
 * Strictly replicates the official printed document (media_1793933492456_feb45b77.png).
 * Used exclusively for PDF generation and printing without affecting the website preview UI.
 */
export const EccOfficialPdfTemplate = forwardRef(({
  student,
  academicYear = "២០២៦- ២០២៧",
  courseLevel = "Primary English Program",
  termName = "វគ្គ/ខែ បញ្ចប់វគ្គសិក្សា",
  reportDate = "07/09/2026",
  evaluationData,
  teacherComments,
  foreignTeacherComments,
  foreignTeacherName = "",
  localTeacherName = "Teacher Veasna",
  className = "",
  id = "ecc-official-pdf-export-sheet"
}, ref) => {
  if (!student) return null;

  // Derive Official Student ID (e.g. 20260747, 20260748, 201020)
  const studentIdDisplay = getOfficialStudentId(student);

  // Real student profile photograph extraction (strictly excluding cartoon avatars and default SVGs)
  const rawPhoto = student.avatar || student.photo || student.photoUrl || student.profilePhoto || null;
  const isRealPhoto = Boolean(
    rawPhoto &&
    typeof rawPhoto === 'string' &&
    rawPhoto.trim() !== '' &&
    !rawPhoto.includes('dicebear.com') &&
    !rawPhoto.includes('ui-avatars.com') &&
    !(rawPhoto.startsWith('data:image/svg+xml') && rawPhoto.includes('%3Crect'))
  );
  const photoUrl = isRealPhoto ? rawPhoto.trim() : null;

  // Safe string sanitization preventing raw template variables like undefined, null, ::studentId
  const sanitize = (val, fallback = '—') => {
    if (val === null || val === undefined || val === '') return fallback;
    const str = String(val).trim();
    if (str === 'undefined' || str === 'null' || str.startsWith('::')) return fallback;
    return str;
  };

  // Student names
  const safeKhmerName = sanitize(student.khmerName || student.name, 'ដារា សុខ');
  const safeEnglishName = sanitize(
    (student.name || 'Dara Sok').replace(/\(.*?\)/g, '').trim().toUpperCase(),
    'DARA SOK'
  );

  // Gender in Khmer
  const genderKhmer = student.gender === 'Female' || student.gender === 'ស្រី' ? 'ស្រី' : 'ប្រុស';

  // Academic metadata
  const safeGradeLevel = sanitize(student.grade || student.gradeKhmer || student.levelGroup, 'Grade 5');
  const safeClassName = sanitize(student.className || className, 'ENG-G5-A');
  const safeCourse = sanitize(
    student.course || (courseLevel && courseLevel !== 'All Courses' ? courseLevel : 'Primary English Program'),
    'Primary English Program'
  );
  const safeTeacher = sanitize(student.teacher || localTeacherName, 'Teacher Sophea');
  const safeReportDate = sanitize(
    reportDate || student?.assessmentDate || student?.enrollmentDate || student?.dateRecorded,
    '2026-11-06'
  );

  // Course title for the header line (sits directly on red dotted line)
  const displayCourseLevel = courseLevel && courseLevel !== 'All Courses' && courseLevel !== 'All'
    ? courseLevel
    : (student.course || 'Primary English Program');

  // Criteria matching official ECC sheet
  const defaultCriteria = [
    { no: '១', name: 'វត្តមាន', max: 10, score: null, grade: '—' },
    { no: '២', name: 'ការសន្ទនាជាប្រចាំថ្ងៃ', max: 15, score: null, grade: '—' },
    { no: '៣', name: 'ការសន្ទនាជាប្រចាំសប្តាហ៍', max: 20, score: null, grade: '—' },
    { no: '៤', name: 'ការធ្វើតេស្តជាមួយបរទេស', max: 30, score: null, grade: '—' },
    { no: '៥', name: 'ប្រឡងបញ្ចប់', max: 25, score: null, grade: '—' },
  ];

  const sourceCriteria = evaluationData && Array.isArray(evaluationData) && evaluationData.length > 0
    ? evaluationData
    : defaultCriteria;

  const criteria = sourceCriteria.map((item, idx) => {
    const rawVal = item.score !== undefined ? item.score : item.obtainedScore !== undefined ? item.obtainedScore : item.obtained_score;
    const isEntered = rawVal !== null && rawVal !== undefined && rawVal !== '' && !isNaN(Number(rawVal));
    const scoreVal = isEntered ? Number(rawVal) : null;
    const max = Number(item.max || item.maxScore || item.max_score || 0);
    const ratio = (isEntered && max > 0) ? (scoreVal / max) * 100 : null;
    let itemGrade = '—';
    if (isEntered && ratio !== null) {
      if (ratio >= 90) itemGrade = 'A';
      else if (ratio >= 80) itemGrade = 'B';
      else if (ratio >= 70) itemGrade = 'C';
      else if (ratio >= 60) itemGrade = 'D';
      else itemGrade = 'F';
    } else if (item.grade && item.grade !== '-') {
      itemGrade = item.grade;
    }
    const noDisplay = item.no || ['១','២','៣','៤','៥','៦','៧','៨','៩','១០'][idx] || (idx + 1);

    return {
      ...item,
      no: noDisplay,
      max,
      score: scoreVal,
      isEntered,
      ratio,
      grade: itemGrade
    };
  });

  const enteredCount = criteria.filter(c => c.isEntered).length;
  const isComplete = criteria.length > 0 && enteredCount === criteria.length;
  const totalMax = criteria.reduce((sum, c) => sum + c.max, 0);
  const totalScore = isComplete ? criteria.reduce((sum, c) => sum + (c.score || 0), 0) : null;
  const percentage = (isComplete && totalMax > 0) ? (totalScore / totalMax) * 100 : null;

  let finalGrade = '—';
  if (isComplete && percentage !== null) {
    if (percentage >= 90) finalGrade = 'A';
    else if (percentage >= 80) finalGrade = 'B';
    else if (percentage >= 70) finalGrade = 'C';
    else if (percentage >= 60) finalGrade = 'D';
    else finalGrade = 'F';
  }

  const isPassed = isComplete && percentage !== null && percentage >= 60 && finalGrade !== 'F';
  const isFailed = isComplete && !isPassed;

  // Teacher Comments
  const defaultKhmerComments = [
    "-ជាសិស្សសកម្មក្នុងការសិក្សា",
    "-ជាសិស្សមានភាពអត់ធ្មត់លើការសិក្សា",
    "-ជាសិស្សមានការតាំងចិត្តខ្ពស់លើការសិក្សា"
  ];

  const prefixTitle = genderKhmer === 'ស្រី' ? 'Miss' : 'Mr.';
  const defaultForeignComments = [
    `1. ${prefixTitle} ${safeEnglishName} demonstrates a positive attitude toward learning English.`,
    `2. He is encouraged to improve his speaking confidence, vocabulary, pronunciation, through regular practice with ${safeTeacher}.`,
    "3. With consistent effort and dedication, he can achieve greater progress in English communication."
  ];

  let khComments = defaultKhmerComments;
  if (teacherComments) {
    if (Array.isArray(teacherComments)) {
      const f = teacherComments.map(s => String(s || '').trim()).filter(Boolean);
      if (f.length > 0) khComments = f;
    } else {
      const f = String(teacherComments).split('\n').map(s => s.trim()).filter(Boolean);
      if (f.length > 0) khComments = f;
    }
  }

  let enComments = defaultForeignComments;
  if (foreignTeacherComments) {
    if (Array.isArray(foreignTeacherComments)) {
      const f = foreignTeacherComments.map(s => String(s || '').trim()).filter(Boolean);
      if (f.length > 0) enComments = f;
    } else {
      const f = String(foreignTeacherComments).split('\n').map(s => s.trim()).filter(Boolean);
      if (f.length > 0) enComments = f;
    }
  }

  return (
    <div
      ref={ref}
      id={id}
      className={`ecc-official-pdf-document ecc-pdf-export bg-white text-slate-950 mx-auto select-none print:m-0 print:p-0 ${className}`}
      style={{
        width: '210mm',
        minHeight: '297mm',
        padding: '10mm 15mm 12mm 15mm',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        fontFamily: '"Siemreap", system-ui, sans-serif',
        position: 'relative'
      }}
    >
      {/* ================= TOP MOTTO BAR ================= */}
      <div className="flex items-center justify-between px-1 pb-1 text-[13px] text-[#1a5b8c] font-semibold tracking-wide">
        <span>{OFFICIAL_INSTITUTION.khmerName}</span>
        <span>{OFFICIAL_INSTITUTION.mottoRight}</span>
      </div>

      {/* ================= TOP DOUBLE ORANGE STRIPE ================= */}
      <div className="w-full mb-2">
        <div className="w-full h-[4.5px] bg-[#c58c35]" />
        <div className="w-full h-[2.5px]" />
        <div className="w-full h-[1.5px] bg-[#c58c35]" />
      </div>

      {/* ================= ROW 1: COMPLETE INSTITUTION HEADING (FULL WIDTH, NO PHOTO OVERLAP) ================= */}
      <div className="w-full flex items-center justify-center gap-4 my-1.5 select-none">
        <img
          src={ECC_LOGO_BASE64}
          alt="ECC Logo"
          className="w-[70px] h-[70px] object-contain shrink-0"
          crossOrigin="anonymous"
        />
        <div className="text-center min-w-0">
          <h2
            className="text-[17px] font-bold text-[#0d3b66] leading-tight"
            style={{ fontFamily: '"Moul", serif' }}
          >
            {OFFICIAL_INSTITUTION.khmerName}
          </h2>
          <h3 className="font-report-english text-[14px] font-bold text-[#111827] leading-snug tracking-normal mt-0.5">
            {OFFICIAL_INSTITUTION.englishName}
          </h3>
          <p className="font-report-english text-[12px] font-medium text-[#374151] leading-tight mt-0.5">
            {OFFICIAL_INSTITUTION.department}
          </p>
        </div>
      </div>

      {/* ================= ROW 2: SUBJECT TITLE, ACADEMIC YEAR & RESERVED PHOTO AREA ================= */}
      <div
        className="w-full my-1 select-none"
        style={{
          display: 'grid',
          gridTemplateColumns: '26mm minmax(0, 1fr) 26mm',
          columnGap: '8px',
          alignItems: 'center'
        }}
      >
        {/* Column 1 (Left, 26mm): Balancing spacer so title stays centered on page */}
        <div style={{ width: '26mm' }} aria-hidden="true" />

        {/* Column 2 (Center, minmax(0, 1fr)): Subject Title & Academic Year */}
        <div className="text-center px-1 min-w-0">
          <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 w-full font-bold text-[#c02626] text-[15px] min-w-0">
            <span className="font-report-khmer whitespace-nowrap">
              ព្រឹត្តិប័ត្រពិន្ទុសម្រាប់វគ្គសិក្សា ៖
            </span>
            <span className="font-report-khmer font-bold text-[#c02626] break-words">
              {displayCourseLevel}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center font-report-khmer text-[#0284c7] font-bold text-[14px] mt-1 min-w-0 break-words">
            <span>ឆ្នាំសិក្សា៖ {academicYear || '២០២៦- ២០២៧'}</span>
          </div>
        </div>

        {/* Column 3 (Right, 26mm): Reserved Student Photograph Area (25mm x 33mm, 3:4 portrait) */}
        <div className="flex items-center justify-end" style={{ width: '26mm' }}>
          <div
            className="overflow-hidden bg-white border border-slate-300 shadow-2xs"
            style={{
              width: '25mm',
              height: '33mm',
              boxSizing: 'border-box'
            }}
          >
            {isRealPhoto ? (
              <img
                src={photoUrl}
                alt={`Photograph of ${safeEnglishName}`}
                className="w-full h-full object-cover"
                style={{
                  width: '25mm',
                  height: '33mm',
                  objectFit: 'cover',
                  display: 'block'
                }}
                crossOrigin="anonymous"
                loading="eager"
              />
            ) : (
              <div
                className="w-full h-full flex flex-col items-center justify-center bg-slate-50 border border-dashed border-slate-300"
                style={{
                  width: '25mm',
                  height: '33mm',
                  boxSizing: 'border-box'
                }}
              >
                <span className="text-[9px] font-report-khmer text-slate-400 leading-none text-center">
                  រូបថត
                </span>
                <span className="text-[8px] font-report-english text-slate-400 leading-none mt-0.5">
                  3x4
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= 1. STUDENT INFORMATION (CLEAN 3-COLUMN ROWS) ================= */}
      <div className="mt-2 mb-1.5">
        <h4 className="text-[14px] font-bold text-[#0284c7] mb-2">
          ១. ព័ត៌មានអំពីសិស្សានុសិស្ស
        </h4>
        <div
          className="text-[12.5px] leading-relaxed pl-1"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) auto',
            columnGap: '12px',
            rowGap: '6px',
            alignItems: 'baseline'
          }}
        >
          {/* Row 1 — Column 1 (Left): Student Name (Khmer) */}
          <div className="flex items-baseline truncate pr-1">
            <span className="text-slate-900 shrink-0 whitespace-nowrap">- សិស្សឈ្មោះ :</span>
            <strong className="text-slate-950 font-bold ml-1.5 text-[13px] truncate">
              {safeKhmerName}
            </strong>
          </div>

          {/* Row 1 — Column 2 (Center): Student Name (English) */}
          <div className="flex items-baseline truncate pr-1">
            <span className="text-slate-900 shrink-0 whitespace-nowrap">ជាអក្សរឡាតាំង :</span>
            <strong className="text-slate-950 font-bold ml-1.5 font-report-english text-[12px] tracking-wide uppercase truncate">
              {safeEnglishName}
            </strong>
          </div>

          {/* Row 1 — Column 3 (Right): Student ID */}
          <div className="flex items-baseline justify-end whitespace-nowrap pl-1">
            <span className="text-slate-900 shrink-0 whitespace-nowrap">អត្តលេខសិស្ស :</span>
            <strong className="text-[#dc2626] font-bold text-[13px] ml-1.5 tracking-wide font-report-english whitespace-nowrap">
              {studentIdDisplay}
            </strong>
          </div>

          {/* Row 2 — Column 1 (Left): Gender */}
          <div className="flex items-baseline truncate pr-1">
            <span className="text-slate-900 shrink-0 whitespace-nowrap">- ភេទ :</span>
            <strong className="text-slate-950 font-bold ml-1.5 text-[12.5px]">
              {genderKhmer}
            </strong>
          </div>

          {/* Row 2 — Column 2 (Center & Right): Assessment Date (spans columns 2-3 to prevent any truncation) */}
          <div
            className="flex items-baseline"
            style={{ gridColumn: '2 / -1' }}
          >
            <span className="text-slate-900 shrink-0 whitespace-nowrap">កាលបរិច្ឆេទចុះឈ្មោះសិក្សា :</span>
            <span className="font-report-english text-slate-950 font-semibold text-[12px] ml-1.5 whitespace-nowrap">
              {safeReportDate}
            </span>
          </div>
        </div>
      </div>

      {/* ================= 2. EVALUATION TABLE ================= */}
      <div className="mt-3">
        <h4 className="text-[14px] font-bold text-[#0284c7] text-center mb-1.5">
          ២. តារាងវាយតម្លៃពិន្ទុ
        </h4>
        <table className="w-full border-collapse border border-black text-[12.5px]">
          <thead>
            <tr className="bg-white">
              <th className="border border-black py-1.5 px-2 text-center font-bold text-[#b91c1c] w-[8%]">
                ល.រ
              </th>
              <th className="border border-black py-1.5 px-3 text-center font-bold text-[#b91c1c] w-[44%]">
                បរិយាយការវាយតម្លៃ
              </th>
              <th className="border border-black py-1.5 px-2 text-center font-bold text-[#b91c1c] w-[16%]">
                ពិន្ទុសរុប
              </th>
              <th className="border border-black py-1.5 px-2 text-center font-bold text-[#b91c1c] w-[18%]">
                ពិន្ទុទទួលបាន
              </th>
              <th className="border border-black py-1.5 px-2 text-center font-bold text-[#b91c1c] w-[14%]">
                និទ្ទេស
              </th>
            </tr>
          </thead>
          <tbody>
            {criteria.map((item, idx) => (
              <tr key={idx} className="h-6">
                <td className="border border-black py-1 px-2 text-center font-bold text-slate-950">
                  {item.no}
                </td>
                <td className="border border-black py-1 px-3 text-left font-medium text-slate-950">
                  {item.name}
                </td>
                <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]">
                  {item.max}
                </td>
                <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]">
                  {item.isEntered ? item.score : '—'}
                </td>
                <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]">
                  {item.grade}
                </td>
              </tr>
            ))}

            {/* Total Row */}
            <tr className="h-6">
              <td colSpan={2} className="border border-black py-1 px-3 text-center font-bold text-[#b91c1c]">
                ពិន្ទុសរុប
              </td>
              <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]">
                {totalMax || 100}
              </td>
              <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]">
                {isComplete ? totalScore : '—'}
              </td>
              <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]"></td>
            </tr>

            {/* Final Grade Row */}
            <tr className="h-6">
              <td colSpan={2} className="border border-black py-1 px-3 text-center font-bold text-[#b91c1c]">
                និទ្ទេស
              </td>
              <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]"></td>
              <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]"></td>
              <td className="border border-black py-1 px-2 text-center font-bold text-[#b91c1c]">
                {finalGrade}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Pass / Fail Outcome Checkboxes */}
        <div className="flex items-center justify-center gap-12 text-[13px] text-slate-950 mt-2">
          <span className="font-bold text-[#b91c1c] text-[13.5px]">• លទ្ធផល</span>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-[15px] h-[15px] border border-black text-black font-sans text-[11px] font-bold leading-none">
              {isPassed ? '✓' : ''}
            </span>
            <span className="font-semibold text-slate-950">ជាប់</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-[15px] h-[15px] border border-black text-black font-sans text-[11px] font-bold leading-none">
              {isFailed ? '✓' : ''}
            </span>
            <span className="font-semibold text-slate-950">ធ្លាក់</span>
          </div>
        </div>
      </div>

      {/* ================= 3. TEACHER COMMENTS ================= */}
      <div className="mt-2.5 space-y-2">
        <h4
          className="font-report-khmer text-[13.5px] font-bold text-[#0284c7] tracking-wide"
          style={{ fontFamily: '"Siemreap", system-ui, sans-serif' }}
        >
          ៣. មតិយោបល់របស់គ្រូបង្រៀននិងគ្រូបរទេស
        </h4>

        {/* Local Teacher Comments (Khmer) */}
        <div className="space-y-1">
          <div
            className="font-report-khmer text-[13px] font-bold text-[#dc2626] flex items-center gap-1.5"
            style={{ fontFamily: '"Siemreap", system-ui, sans-serif' }}
          >
            <span>&gt;</span>
            <span>មតិយោបល់របស់គ្រូបង្រៀន</span>
          </div>

          <div className="space-y-1.5 pl-1.5">
            {khComments.map((line, idx) => {
              const trimmed = String(line || '').trim();
              if (!trimmed) return null;
              // Clean leading dash, bullet, asterisk, or numbering from text to ensure consistent bullet presentation
              const cleanText = trimmed.replace(/^(?:[-•*]|\d+[\.)])\s*/, '');
              return (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-left"
                >
                  <span
                    className="font-report-khmer text-slate-800 font-bold select-none shrink-0 text-[13px] leading-[1.8]"
                    style={{ fontFamily: '"Siemreap", system-ui, sans-serif' }}
                    aria-hidden="true"
                  >
                    -
                  </span>
                  <p
                    className="grow m-0 font-report-khmer text-[12.5px] text-slate-950 font-medium leading-[1.8] text-left"
                    style={{
                      fontFamily: '"Siemreap", system-ui, sans-serif',
                      wordBreak: 'break-word',
                      overflowWrap: 'break-word',
                      textRendering: 'optimizeLegibility'
                    }}
                  >
                    {cleanText}
                  </p>
                </div>
              );
            })}

            {khComments.length === 0 && (
              <div className="space-y-3 pl-1.5 pt-1">
                <div className="border-b border-dotted border-slate-300 h-4" />
                <div className="border-b border-dotted border-slate-300 h-4" />
              </div>
            )}
          </div>
        </div>

        {/* Foreign Teacher Comments (English in italics, reddish-brown) */}
        <div className="pt-1.5 space-y-1.5">
          <div
            className="font-report-khmer text-[13px] font-bold text-[#dc2626] flex items-center gap-1.5"
            style={{ fontFamily: '"Siemreap", system-ui, sans-serif' }}
          >
            <span>&gt;</span>
            <span>មតិយោបល់របស់គ្រូបរទេស</span>
          </div>

          <div className="space-y-1.5 pl-1.5 font-report-english">
            {enComments.map((cm, idx) => {
              const trimmed = String(cm || '').trim();
              if (!trimmed) return null;
              // Detect if comment already starts with a number (e.g. "1. " or "1) ")
              const match = trimmed.match(/^(\d+)[\.)]\s*(.*)$/);
              const num = match ? match[1] : (idx + 1);
              const cleanText = match ? match[2] : trimmed;

              return (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-left"
                >
                  <span
                    className="font-report-english text-[#881337] font-bold select-none shrink-0 text-[11.5px] leading-[1.6]"
                    style={{ fontFamily: "'Inter', Arial, sans-serif" }}
                  >
                    {num}.
                  </span>
                  <p
                    className="grow m-0 font-report-english italic text-[11.5px] text-[#881337] font-semibold leading-[1.6] text-left"
                    style={{
                      fontFamily: "'Inter', Arial, sans-serif",
                      wordBreak: 'break-word',
                      overflowWrap: 'break-word'
                    }}
                  >
                    {cleanText}
                  </p>
                </div>
              );
            })}

            {enComments.length === 0 && (
              <div className="space-y-3 pl-1.5 pt-1">
                <div className="border-b border-dotted border-slate-300 h-4" />
                <div className="border-b border-dotted border-slate-300 h-4" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= 4. SIGNATURES & DATES ================= */}
      <div className="mt-3 pt-1">
        <div className="grid grid-cols-3 gap-2 text-center items-start">
          {/* Left Column: Guardian */}
          <div>
            <p className="text-[12.5px] text-slate-950 font-bold">
              បានឃើញនិងឯកភាព
            </p>
            <p className="text-[12px] font-bold text-[#dc2626] mt-0.5">
              ហត្ថលេខាអាណាព្យាបាល
            </p>
            <div className="h-12" />
          </div>

          {/* Center Column: Foreign Teacher */}
          <div>
            <p className="font-report-english text-[11px] text-slate-700">
              Date: ......./................/..............
            </p>
            <p className="font-report-english text-[12px] font-bold text-slate-900 mt-0.5">
              Foreign Teacher's Signature
            </p>
            {/* Real Blue Handwritten Signature */}
            <div className="h-12 flex items-center justify-center my-0.5">
              <img
                src={JADEN_GRUNK_SIGNATURE_BASE64}
                alt="Signature"
                className="h-11 w-auto max-w-[150px] object-contain select-none"
              />
            </div>
          </div>

          {/* Right Column: Local Teacher */}
          <div>
            <p className="text-[11.5px] text-slate-700">
              ម.ស.ខ/ ថ្ងៃទី ..... / .......... / ..........
            </p>
            <div className="h-12 flex items-center justify-center">
              {/* Official teacher signature space */}
            </div>
          </div>
        </div>
      </div>

      {/* ================= BOTTOM DOUBLE ORANGE STRIPE ================= */}
      <div className="w-full mt-3" data-testid="bottom-orange-stripe">
        <div className="w-full h-[4.5px] bg-[#c58c35]" style={{ backgroundColor: '#c58c35', height: '4.5px' }} />
        <div className="w-full h-[2.5px]" style={{ height: '2.5px' }} />
        <div className="w-full h-[1.5px] bg-[#c58c35]" style={{ backgroundColor: '#c58c35', height: '1.5px' }} />
      </div>
    </div>
  );
});

EccOfficialPdfTemplate.displayName = 'EccOfficialPdfTemplate';

