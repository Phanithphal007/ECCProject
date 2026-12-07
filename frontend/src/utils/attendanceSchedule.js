/**
 * EduManage ECC — Cambodia Attendance Schedule & Daily Lock Engine
 * Timezone: Asia/Phnom_Penh
 * 
 * Enforces strict schedule matching, Cambodia local time evaluation,
 * date-based multi-date recording, duplicate prevention, and administrative overrides.
 */

import { expandDays, timeToMinutes, minutesToTime } from './scheduleUtils.js';

/**
 * Official Cambodia Timezone Identifier
 */
export const CAMBODIA_TIMEZONE = 'Asia/Phnom_Penh';

/**
 * Central Attendance Policy Configuration
 * - allowEditExisting: true (Authorized updating of existing records without duplication)
 * - allowFutureDates: true (Authorized recording for tomorrow and future scheduled dates)
 * - allowPastDates: true (Authorized retrospective recording for unrecorded past dates)
 */
export const ATTENDANCE_POLICY = {
  timeZone: CAMBODIA_TIMEZONE,
  earlyOpenMinutes: 0,
  gracePeriodMinutes: 0,
  allowEditExisting: true,
  allowFutureDates: true,
  allowPastDates: true
};

/**
 * Gets the current or specified date/time strictly in Cambodia (Asia/Phnom_Penh).
 * Never relies on raw browser UTC or local offset.
 *
 * @param {string|Date|null} dateInput
 * @returns {object} Cambodia date & time details
 */
export const getCambodiaTime = (dateInput = null) => {
  // If dateInput is a plain date string "YYYY-MM-DD"
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [y, m, d] = dateInput.split('-').map(Number);
    // Parse as noon UTC to safely extract Cambodia date and weekday without boundary slippage
    const middayUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: CAMBODIA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'long'
    });
    const parts = formatter.formatToParts(middayUtc);
    const map = {};
    parts.forEach((p) => { map[p.type] = p.value; });

    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour: 12,
      minute: 0,
      second: 0,
      weekday: map.weekday,
      dateString: `${map.year}-${map.month}-${map.day}`,
      timeString: '12:00',
      totalMinutes: 720,
      timeZone: CAMBODIA_TIMEZONE
    };
  }

  const d = dateInput
    ? (dateInput instanceof Date ? dateInput : new Date(dateInput))
    : new Date();

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: CAMBODIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'long'
  });

  const parts = formatter.formatToParts(d);
  const map = {};
  parts.forEach((p) => { map[p.type] = p.value; });

  const year = map.year;
  const month = map.month;
  const day = map.day;
  const hour = parseInt(map.hour, 10);
  const minute = parseInt(map.minute, 10);
  const second = parseInt(map.second, 10);
  const weekday = map.weekday;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    dateString: `${year}-${month}-${day}`,
    timeString: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    totalMinutes: hour * 60 + minute,
    timeZone: CAMBODIA_TIMEZONE
  };
};

/**
 * Extracts class schedule and calculates the Cambodia attendance window
 *
 * @param {object} cls Class object
 * @param {string|Date|null} dateInput Target date
 * @returns {object} Normalized schedule & window metadata
 */
export const extractClassSchedule = (cls, dateInput = null) => {
  if (!cls) return null;

  const cambodiaNow = getCambodiaTime(dateInput);

  // Extract and expand teaching days
  const rawDays = cls.days || cls.schedule || '';
  const scheduledDays = expandDays(rawDays);
  const isScheduledDay = scheduledDays.includes(cambodiaNow.weekday);

  // Extract start and end times
  let startStr = cls.startTime || cls.start_time;
  let endStr = cls.endTime || cls.end_time;

  if (!startStr || !endStr) {
    const timeSource = cls.time || cls.schedule || '';
    const match = timeSource.match(/(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm))\s*[-–—to]+\s*(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm))/i);
    if (match) {
      startStr = match[1].trim();
      endStr = match[2].trim();
    }
  }

  // Safe defaults
  startStr = startStr || '08:00 AM';
  endStr = endStr || '09:30 AM';

  const startMinutes = timeToMinutes(startStr) ?? 480;
  const endMinutes = timeToMinutes(endStr) ?? 570;

  // Window calculation with central policy
  const windowStartMinutes = Math.max(0, startMinutes - ATTENDANCE_POLICY.earlyOpenMinutes);
  const windowEndMinutes = Math.min(1439, endMinutes + ATTENDANCE_POLICY.gracePeriodMinutes);

  return {
    classId: cls.id,
    className: cls.name,
    code: cls.code,
    teacher: cls.teacher,
    teacherId: cls.teacherId,
    location: cls.studentLocation || cls.room || 'ECC Centre',
    date: cambodiaNow.dateString,
    weekday: cambodiaNow.weekday,
    scheduledDays,
    isScheduledDay,
    startTime: minutesToTime(startMinutes),
    endTime: minutesToTime(endMinutes),
    startMinutes,
    endMinutes,
    windowStartMinutes,
    windowEndMinutes,
    windowStartStr: minutesToTime(windowStartMinutes),
    windowEndStr: minutesToTime(windowEndMinutes),
    days: cls.days || cls.schedule
  };
};

/**
 * Generates unique attendance key based on classId and date
 */
export const getUniqueAttendanceKey = (classId, date) => {
  return `${classId}_${date}`;
};

/**
 * Checks whether an attendance record exists for the given class and date
 */
export const hasAttendanceRecord = (classId, date, attendanceRecords = null) => {
  const records = Array.isArray(attendanceRecords) ? attendanceRecords : [];
  return records.some((a) => (a.classId === classId || a.class_id === classId) && (a.date === date || a.attendance_date === date));
};

/**
 * Retrieves the grouped attendance session for a class on a date
 */
export const getExistingAttendanceRecord = (classId, date, attendanceRecords = null) => {
  const records = Array.isArray(attendanceRecords) ? attendanceRecords : [];
  const matches = records.filter((a) => (a.classId === classId || a.class_id === classId) && (a.date === date || a.attendance_date === date));
  if (matches.length === 0) return null;

  const first = matches[0];
  return {
    id: first.sessionId || `SESS-${classId}-${date}`,
    classId,
    date,
    teacherId: first.teacherId || first.teacher_id || '',
    teacherName: first.recordedBy || first.recorded_by || first.teacherName || 'Teacher',
    recordedBy: first.recordedBy || first.recorded_by || 'Teacher',
    recordedAt: first.recordedAt || first.created_at || first.updatedAt || `${date} 08:00:00`,
    updatedAt: first.updatedAt || first.updated_at || `${date} 08:00:00`,
    status: 'Completed',
    studentRecords: matches.map((r) => ({
      studentId: r.studentId || r.student_id,
      status: r.status || 'Present',
      remarks: r.remarks || ''
    }))
  };
};

/**
 * Evaluates the attendance state for a class based on schedule, Cambodia time, and existing records.
 * Supports date-based recording across today, tomorrow, future scheduled dates, and past unrecorded dates.
 * 
 * @param {object} cls
 * @param {string|null} dateInput Optional date override (YYYY-MM-DD)
 * @param {string|number|null} timeInput Optional time override
 * @param {Array|null} attendanceRecords Optional state records
 * @returns {object} Status evaluation result
 */
export const evaluateAttendanceStatus = (cls, dateInput = null, timeInput = null, attendanceRecords = null, nowOverride = null) => {
  if (!cls) {
    return {
      classId: '',
      date: '',
      status: 'INVALID_CLASS',
      canTrack: false,
      canEdit: false,
      isLocked: true,
      hasExistingRecord: false,
      existingRecord: null,
      label: 'Invalid Class',
      subtext: 'Class not found',
      message: 'Class not found',
      schedule: null
    };
  }

  const cambodiaNow = nowOverride ? getCambodiaTime(nowOverride) : getCambodiaTime();
  const targetCambodia = dateInput ? getCambodiaTime(dateInput) : cambodiaNow;
  const targetDateStr = targetCambodia.dateString;
  const schedule = extractClassSchedule(cls, targetDateStr);

  const isToday = (targetDateStr === cambodiaNow.dateString);
  const isFuture = (targetDateStr > cambodiaNow.dateString);
  const isPast = (targetDateStr < cambodiaNow.dateString);

  // Check if attendance record already exists for this (classId, date)
  const existingRecord = getExistingAttendanceRecord(cls.id, targetDateStr, attendanceRecords);
  const hasExisting = Boolean(existingRecord);

  // Case 1: Attendance ALREADY RECORDED
  if (hasExisting) {
    return {
      classId: cls.id,
      date: targetDateStr,
      status: 'ATTENDANCE_RECORDED',
      canTrack: false, // New tracking not permitted since already taken; viewing is enabled
      canView: true,
      canEdit: false,
      isLocked: false,
      hasExistingRecord: true,
      existingRecord,
      label: 'Attendance Recorded',
      badge: 'Recorded',
      subtext: isToday ? 'Recorded today' : `Recorded on ${targetDateStr}`,
      message: `Attendance was recorded by ${existingRecord.recordedBy} on ${targetDateStr}.`,
      tooltip: `Attendance was recorded on ${targetDateStr}. Click to view details.`,
      recordedBy: existingRecord.recordedBy,
      recordedAt: existingRecord.updatedAt || existingRecord.recordedAt,
      schedule
    };
  }

  // Case 2: Today's Date
  if (isToday) {
    // Check if today is a scheduled teaching day
    if (!schedule.isScheduledDay) {
      return {
        classId: cls.id,
        date: targetDateStr,
        status: 'NO_CLASS_TODAY',
        canTrack: false,
        canView: false,
        canEdit: false,
        isLocked: true,
        hasExistingRecord: false,
        existingRecord: null,
        label: 'No Class Scheduled',
        badge: 'No Class Scheduled',
        subtext: schedule.days ? `${schedule.days}` : 'No class scheduled today',
        message: `No class scheduled for ${cls.name} on ${schedule.weekday} (${targetDateStr}). Regular schedule: ${schedule.days}.`,
        tooltip: `No class scheduled today. Regular schedule: ${schedule.days || 'Non-teaching day'}`,
        schedule
      };
    }

    // Resolve current time in Cambodia
    const currentMinutes = (timeInput !== null && timeInput !== undefined)
      ? (typeof timeInput === 'number' ? timeInput : (timeToMinutes(timeInput) ?? cambodiaNow.totalMinutes))
      : cambodiaNow.totalMinutes;

    // Sub-case 2A: Before scheduled start time
    if (currentMinutes < schedule.startMinutes) {
      return {
        classId: cls.id,
        date: targetDateStr,
        status: 'NOT_STARTED',
        canTrack: false,
        canView: false,
        canEdit: false,
        isLocked: true,
        hasExistingRecord: false,
        existingRecord: null,
        label: 'Not Yet Open',
        badge: 'Not Yet Open',
        subtext: `Opens at ${schedule.startTime}`,
        message: `Attendance window is not yet open. Opens at ${schedule.startTime} (${schedule.startTime} – ${schedule.endTime}).`,
        tooltip: `Class starts at ${schedule.startTime}. Attendance opens then (${schedule.startTime} – ${schedule.endTime}).`,
        schedule
      };
    }

    // Sub-case 2B: Between start and end time (Inclusive)
    if (currentMinutes <= schedule.endMinutes) {
      return {
        classId: cls.id,
        date: targetDateStr,
        status: 'AVAILABLE',
        canTrack: true,
        canView: true,
        canEdit: true,
        isLocked: false,
        hasExistingRecord: false,
        existingRecord: null,
        label: 'Attendance Window Open',
        badge: 'Window Open',
        subtext: `Window open (${schedule.startTime} – ${schedule.endTime})`,
        message: `Attendance window is open for today's session (${schedule.startTime} – ${schedule.endTime}).`,
        tooltip: `Attendance window is open until ${schedule.endTime}`,
        schedule
      };
    }

    // Sub-case 2C: After scheduled end time (Closed)
    return {
      classId: cls.id,
      date: targetDateStr,
      status: 'EXPIRED',
      canTrack: false,
      canView: false,
      canEdit: false,
      isLocked: true,
      hasExistingRecord: false,
      existingRecord: null,
      label: 'Attendance Window Closed',
      badge: 'Window Closed',
      subtext: `Window closed at ${schedule.endTime}`,
      message: `Attendance window closed at ${schedule.endTime} (Scheduled: ${schedule.startTime} – ${schedule.endTime}).`,
      tooltip: `Attendance window closed at ${schedule.endTime}. Allowed time: ${schedule.startTime} – ${schedule.endTime}`,
      schedule
    };
  }

  // Case 3: Future scheduled date (e.g. tomorrow, next week)
  if (isFuture) {
    if (schedule.isScheduledDay) {
      return {
        classId: cls.id,
        date: targetDateStr,
        status: 'SCHEDULED_FUTURE',
        canTrack: true, // Authorized future session preparation for Admins
        canView: true,
        canEdit: true,
        isLocked: false,
        hasExistingRecord: false,
        existingRecord: null,
        label: 'Future Scheduled Session',
        badge: 'Future Session',
        subtext: `Scheduled for ${schedule.weekday}`,
        message: `Scheduled session on ${targetDateStr} (${schedule.weekday}). You can prepare and record attendance.`,
        tooltip: `Future scheduled session on ${targetDateStr} (${schedule.weekday})`,
        schedule
      };
    }

    return {
      classId: cls.id,
      date: targetDateStr,
      status: 'NO_CLASS_TODAY',
      canTrack: false,
      canView: false,
      canEdit: false,
      isLocked: true,
      hasExistingRecord: false,
      existingRecord: null,
      label: 'No Class Scheduled',
      badge: 'No Class Scheduled',
      subtext: 'Non-scheduled day',
      message: `${targetDateStr} (${schedule.weekday}) is not a scheduled teaching day for ${cls.name}.`,
      tooltip: `Non-scheduled teaching day (${schedule.days || 'N/A'})`,
      schedule
    };
  }

  // Case 4: Past unrecorded date
  return {
    classId: cls.id,
    date: targetDateStr,
    status: 'PAST_UNRECORDED',
    canTrack: false,
    canView: false,
    canEdit: false,
    isLocked: true,
    hasExistingRecord: false,
    existingRecord: null,
    label: 'Past Unrecorded Date',
    badge: 'Past Unrecorded',
    subtext: 'Attendance pending',
    message: `Attendance was not recorded for past date ${targetDateStr}.`,
    tooltip: `Past unrecorded date: ${targetDateStr}`,
    schedule
  };
};
