/**
 * Automated Bilingual Teacher Remarks Generator — ECC EduManage
 *
 * Uses the official 500-variation bilingual Teacher Remark Bank
 * (100 unique variations each for grades A, B, C, D, and F).
 *
 * Guarantees:
 * - Deterministic per-student variation selection so two students with the
 *   same grade automatically receive different remark variations.
 * - Explicit cycling via `variationOffset` when a teacher clicks Regenerate.
 * - Never auto-overwrites existing or manually edited remarks.
 */

import {
  TEACHER_REMARK_BANK,
  SUPPORTED_REMARK_GRADES,
  getRemarkBankStats
} from '../data/teacherRemarkBank.js';

const normalizeGrade = (grade, percentage = null) => {
  const g = String(grade || '').trim().toUpperCase();
  if (SUPPORTED_REMARK_GRADES.includes(g)) return g;
  if (percentage !== null && percentage !== undefined && !isNaN(Number(percentage))) {
    const pct = Number(percentage);
    if (pct >= 90) return 'A';
    if (pct >= 80) return 'B';
    if (pct >= 70) return 'C';
    if (pct >= 60) return 'D';
    return 'F';
  }
  return 'C';
};

/**
 * Stable FNV-1a 32-bit hash for deterministic student variation assignment.
 */
const hashSeed = (input) => {
  const str = String(input || '');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

/**
 * Analyze student score items to determine top strength and primary improvement focus.
 */
const analyzeScoreItems = (items = []) => {
  const validItems = (Array.isArray(items) ? items : [])
    .filter((i) => {
      const max = Number(i.maxScore ?? i.max ?? 0);
      const obt = i.obtainedScore ?? i.score;
      return max > 0 && obt !== null && obt !== undefined && obt !== '' && !isNaN(Number(obt));
    })
    .map((i) => {
      const max = Number(i.maxScore ?? i.max);
      const obt = Number(i.obtainedScore ?? i.score);
      return {
        name: String(i.name || i.label || '').trim() || 'classroom communication',
        pct: (obt / max) * 100
      };
    });

  if (validItems.length === 0) {
    return {
      strength: 'speaking, listening, and classroom participation',
      focus: 'speaking confidence, vocabulary, and pronunciation'
    };
  }

  const sorted = [...validItems].sort((a, b) => b.pct - a.pct);
  const top = sorted.slice(0, Math.min(2, sorted.length)).map((x) => x.name.toLowerCase());
  const bottom = [...sorted].reverse().slice(0, Math.min(2, sorted.length)).map((x) => x.name.toLowerCase());

  return {
    strength: top.join(' and '),
    focus: bottom.join(' and ')
  };
};

/**
 * Interpolate personalization tokens into a remark template line.
 */
const applyTokens = (template, tokens) => {
  return String(template || '')
    .replace(/\{title\}/g, tokens.title)
    .replace(/\{name\}/g, tokens.name)
    .replace(/\{pronoun\}/g, tokens.pronoun)
    .replace(/\{Pronoun\}/g, tokens.Pronoun)
    .replace(/\{possessive\}/g, tokens.possessive)
    .replace(/\{object\}/g, tokens.object)
    .replace(/\{teacher\}/g, tokens.teacher)
    .replace(/\{strength\}/g, tokens.strength)
    .replace(/\{focus\}/g, tokens.focus);
};

/**
 * Build personalization tokens from student and evaluation data.
 */
const buildTokens = ({ student = {}, teacherName = 'Teacher Sophea', items = [] }) => {
  const rawName = student?.name || student?.studentName || 'Student';
  const name = String(rawName).trim().toUpperCase();
  const gender = String(student?.gender || '').toLowerCase();
  const isFemale = gender === 'female' || gender === 'f' || gender === 'ស្រី';

  const { strength, focus } = analyzeScoreItems(items);

  return {
    title: isFemale ? 'Miss' : 'Mr.',
    name,
    pronoun: isFemale ? 'she' : 'he',
    Pronoun: isFemale ? 'She' : 'He',
    possessive: isFemale ? 'her' : 'his',
    object: isFemale ? 'her' : 'him',
    teacher: String(teacherName || 'Teacher Sophea').trim() || 'Teacher Sophea',
    strength,
    focus
  };
};

/**
 * Resolve a deterministic variation object from the 500-variation bank.
 */
export const selectRemarkVariation = ({
  student = {},
  grade = 'C',
  percentage = null,
  periodId = '',
  variationOffset = 0,
  explicitIndex = null
}) => {
  const normalizedGrade = normalizeGrade(grade, percentage);
  const pool = TEACHER_REMARK_BANK[normalizedGrade] || TEACHER_REMARK_BANK.C;

  if (explicitIndex !== null && explicitIndex !== undefined && !isNaN(Number(explicitIndex))) {
    const idx = ((Number(explicitIndex) % pool.length) + pool.length) % pool.length;
    return pool[idx];
  }

  const studentKey = [
    student?.studentId || student?.student_id || student?.studentCode || student?.id || '',
    student?.name || '',
    periodId || '',
    normalizedGrade
  ].join('|');

  const baseIndex = hashSeed(studentKey) % pool.length;
  const offset = Number(variationOffset) || 0;
  // Use coprime step (7) on regenerate so consecutive clicks jump across all 3 lines
  const finalIndex = ((baseIndex + offset * 7) % pool.length + pool.length) % pool.length;

  return pool[finalIndex];
};

/**
 * Parse a multiline remark string or array into a normalized 3-line array.
 */
export const parseRemarksToLines = (rawRemarks, fallbackLines = []) => {
  if (Array.isArray(rawRemarks)) {
    const cleaned = rawRemarks.map((l) => String(l ?? '').trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallbackLines;
  }
  if (typeof rawRemarks === 'string' && rawRemarks.trim() !== '') {
    const cleaned = rawRemarks
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallbackLines;
  }
  return fallbackLines;
};

export const remarkGeneratorService = {
  getRemarkBankStats,
  selectRemarkVariation,
  parseRemarksToLines,

  /**
   * Generate structured bilingual remarks (3 Khmer lines + 3 English lines) + metadata.
   * Supports both direct params ({ student, grade, percentage, items, teacherName, periodId, variationOffset })
   * and StudentScoresView params ({ student, items, metrics, options: { leadTeacher, course }, periodId, variationOffset }).
   */
  generateBilingualRemarks(params = {}) {
    const {
      student = {},
      metrics = null,
      options = {},
      percentage = null,
      grade = null,
      items = [],
      teacherName = null,
      periodId = '',
      variationOffset = 0,
      explicitIndex = null
    } = params;

    const resolvedPercentage = percentage ?? metrics?.percentage ?? null;
    const resolvedGrade = grade ?? metrics?.grade ?? null;
    const resolvedTeacher = teacherName || options?.leadTeacher || student?.teacher || 'Teacher Sophea';

    const variation = selectRemarkVariation({
      student,
      grade: resolvedGrade,
      percentage: resolvedPercentage,
      periodId,
      variationOffset,
      explicitIndex
    });

    const tokens = buildTokens({ student, teacherName: resolvedTeacher, items });
    const khmerLines = variation.khmer.map((line) => applyTokens(line, tokens));
    const englishLines = variation.english.map((line) => applyTokens(line, tokens));
    const khmerText = khmerLines.join('\n');
    const englishText = englishLines.join('\n');

    return {
      variationId: variation.id,
      variationIndex: variation.index,
      grade: variation.grade,
      khmerLines,
      englishLines,
      khmer: khmerText,
      english: englishText,
      khmerRemarks: khmerText,
      englishRemarks: englishText
    };
  },

  /**
   * Generate professional English remarks (3 numbered lines joined by newline).
   */
  generateEnglishRemarks(params = {}) {
    return this.generateBilingualRemarks(params).english;
  },

  /**
   * Generate natural Khmer remarks (3 bulleted lines joined by newline).
   */
  generateKhmerRemarks(params = {}) {
    return this.generateBilingualRemarks(params).khmer;
  },

  /**
   * Generate both English and Khmer remarks together (backward-compatible signature).
   */
  generateBothRemarks(params = {}) {
    return this.generateBilingualRemarks(params);
  }
};
