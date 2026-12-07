/**
 * Standard preset category templates for adding score items to an assessment gradebook
 */
export const ASSESSMENT_PRESETS = [
  { name: 'Attendance', nameKhmer: 'វត្តមាន', maxScore: 10 },
  { name: 'Daily Conversation', nameKhmer: 'ការសន្ទនាជាប្រចាំថ្ងៃ', maxScore: 15 },
  { name: 'Weekly Conversation', nameKhmer: 'ការសន្ទនាជាប្រចាំសប្តាហ៍', maxScore: 20 },
  { name: 'Test with Foreign Teacher', nameKhmer: 'ការធ្វើតេស្តជាមួយបរទេស', maxScore: 30 },
  { name: 'Final Exam', nameKhmer: 'ប្រឡងបញ្ចប់', maxScore: 25 },
  { name: 'Vocabulary', nameKhmer: 'វាក្យសព្ទ', maxScore: 10 },
  { name: 'Reading', nameKhmer: 'អំណាន', maxScore: 15 },
  { name: 'Grammar', nameKhmer: 'វេយ្យាករណ៍', maxScore: 15 }
];

/**
 * Standard 5-row default assessment breakdown template automatically generated for new enrollments
 * Total Maximum Score: 10 + 15 + 20 + 30 + 25 = 100
 */
export const DEFAULT_ASSESSMENT_TEMPLATE_ITEMS = [
  { name: 'Attendance', nameKhmer: 'វត្តមាន', maxScore: 10, obtainedScore: null },
  { name: 'Daily Conversation', nameKhmer: 'ការសន្ទនាជាប្រចាំថ្ងៃ', maxScore: 15, obtainedScore: null },
  { name: 'Weekly Conversation', nameKhmer: 'ការសន្ទនាជាប្រចាំសប្តាហ៍', maxScore: 20, obtainedScore: null },
  { name: 'Test with Foreign Teacher', nameKhmer: 'ការធ្វើតេស្តជាមួយបរទេស', maxScore: 30, obtainedScore: null },
  { name: 'Final Exam', nameKhmer: 'ប្រឡងបញ្ចប់', maxScore: 25, obtainedScore: null }
];


