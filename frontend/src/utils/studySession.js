/**
 * Shared Study Session (វេនសិក្សា) formatting & validation utilities for ECC EduManage.
 * Supports Morning (វេនព្រឹក), Afternoon (វេនរសៀល), and Evening (វេនល្ងាច).
 */

import { timeToMinutes, timeTo12H } from './scheduleUtils';

export const STUDY_SESSION_OPTIONS = [
  { key: 'Morning', labelEn: 'Morning', labelKh: 'វេនព្រឹក', defaultStart24: '08:00', defaultEnd24: '10:00' },
  { key: 'Afternoon', labelEn: 'Afternoon', labelKh: 'វេនរសៀល', defaultStart24: '13:00', defaultEnd24: '15:00' },
  { key: 'Evening', labelEn: 'Evening', labelKh: 'វេនល្ងាច', defaultStart24: '17:30', defaultEnd24: '19:00' }
];

export const classifySessionByStartTime = (timeStr) => {
  const mins = timeToMinutes(timeStr);
  if (mins === null || mins === undefined || isNaN(mins)) return 'Morning';
  if (mins < 12 * 60) return 'Morning';
  if (mins < 17 * 60) return 'Afternoon';
  return 'Evening';
};

export const getSessionMeta = (sessionKey) => {
  return STUDY_SESSION_OPTIONS.find((s) => s.key === sessionKey) || STUDY_SESSION_OPTIONS[0];
};

/**
 * Validate that endTime is strictly later than startTime (supports 24h "08:00" or 12h "08:00 AM").
 */
export const isEndTimeAfterStartTime = (startTime, endTime) => {
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  if (s === null || e === null || isNaN(s) || isNaN(e)) return false;
  return e > s;
};

/**
 * Format a Study Session string from sessionKey + start/end times (24h or 12h).
 * Example: "Morning (08:00 AM – 10:00 AM)"
 */
export const formatStudySessionLabel = (sessionKey, startTime, endTime, lang = 'en') => {
  if (!startTime || !endTime) return '';
  const start12 = /[ap]m/i.test(String(startTime)) ? String(startTime).trim() : timeTo12H(startTime);
  const end12 = /[ap]m/i.test(String(endTime)) ? String(endTime).trim() : timeTo12H(endTime);
  const key = sessionKey || classifySessionByStartTime(start12);
  const meta = getSessionMeta(key);
  if (lang === 'km') {
    return `${meta.labelKh} (${start12} – ${end12})`;
  }
  return `${meta.labelEn} (${start12} – ${end12})`;
};

/**
 * Format bilingual Study Session for the Official ECC Receipt PDF:
 * e.g. "Morning (08:00 AM – 10:00 AM)" -> "វេនព្រឹក / Morning (08:00 AM – 10:00 AM)"
 * Preserves already-bilingual or custom strings cleanly.
 */
export const formatReceiptStudySession = (rawSession) => {
  const str = String(rawSession || '').trim();
  if (!str) return 'មិនទាន់កំណត់ (Not configured)';
  if (str.includes('វេនព្រឹក') || str.includes('វេនរសៀល') || str.includes('វេនល្ងាច')) {
    return str;
  }
  if (/^Morning\b/i.test(str)) return `វេនព្រឹក — ${str}`;
  if (/^Afternoon\b/i.test(str)) return `វេនរសៀល — ${str}`;
  if (/^Evening\b/i.test(str)) return `វេនល្ងាច — ${str}`;
  return str;
};

/**
 * Derive authoritative Study Session display directly from a real database class record.
 * Never invents a time if the class has no configured schedule.
 */
export const deriveStudySessionFromClass = (cls, lang = 'en') => {
  if (!cls) {
    return { configured: false, label: '', sessionKey: null, timeRange: null };
  }

  // Prefer server-computed studySession if present
  if (cls.studySessionConfigured === true && cls.studySession) {
    return {
      configured: true,
      label: lang === 'km' && cls.studySessionKhmer ? cls.studySessionKhmer : cls.studySession,
      labelEn: cls.studySession,
      labelKh: cls.studySessionKhmer || cls.studySession,
      sessionKey: cls.studySessionKey || classifySessionByStartTime(cls.startTime),
      timeRange: cls.timeRange || cls.time || null
    };
  }

  // Parse from cls.time if present (e.g. "08:00 AM – 10:00 AM")
  const rawTime = String(cls.time || '').trim();
  if (rawTime) {
    const parts = rawTime.split(/\s*[–-]\s*/);
    if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
      const start12 = parts[0].trim();
      const end12 = parts[1].trim();
      if (isEndTimeAfterStartTime(start12, end12)) {
        const key = classifySessionByStartTime(start12);
        const labelEn = formatStudySessionLabel(key, start12, end12, 'en');
        const labelKh = formatStudySessionLabel(key, start12, end12, 'km');
        return {
          configured: true,
          label: lang === 'km' ? labelKh : labelEn,
          labelEn,
          labelKh,
          sessionKey: key,
          timeRange: `${start12} – ${end12}`
        };
      }
    }
  }

  return { configured: false, label: '', labelEn: '', labelKh: '', sessionKey: null, timeRange: null };
};
