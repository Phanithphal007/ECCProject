import { apiClient } from './apiClient.js';

/**
 * Grade scale:
 * 90–100% = A
 * 80–89.99% = B
 * 70–79.99% = C
 * 60–69.99% = D
 * Below 60% = F
 */
export const getGradeFromPercentage = (percentage) => {
  if (percentage === null || percentage === undefined || isNaN(percentage)) {
    return null;
  }
  const pct = Number(percentage);
  if (pct >= 90) return 'A';
  if (pct >= 80) return 'B';
  if (pct >= 70) return 'C';
  if (pct >= 60) return 'D';
  return 'F';
};

/**
 * Calculate individual assessment category score, percentage, and grade.
 * Never treats NULL as zero.
 */
export const calculateIndividualGrade = (obtainedScore, maxScore) => {
  const isEntered = obtainedScore !== null && obtainedScore !== undefined && obtainedScore !== '' && !isNaN(Number(obtainedScore));
  const max = Number(maxScore) || 0;

  if (!isEntered) {
    return {
      obtainedScore: null,
      maxScore: max,
      percentage: null,
      grade: null,
      isEntered: false,
      displayText: 'Not Recorded',
      gradeDisplay: '—'
    };
  }

  const obt = Number(obtainedScore);
  const percentage = max > 0 ? Number(((obt / max) * 100).toFixed(2)) : 0;
  const grade = getGradeFromPercentage(percentage);

  return {
    obtainedScore: obt,
    maxScore: max,
    percentage,
    grade,
    isEntered: true,
    displayText: `${obt}/${max} (${percentage}%)`,
    gradeDisplay: grade
  };
};

/**
 * Calculate both individual assessment grades and overall final student grade.
 * 
 * Rules:
 * - Each row independently calculates: Percentage = (Obtained / Max) * 100 and Letter Grade (A, B, C, D, F)
 * - Overall calculation: Total Obtained = Sum of all 5 obtained scores, Total Max = 100, Overall % = (Total Obtained / 100) * 100
 * - If ANY required score is missing, row displays 'Not Recorded' and overall result is marked 'Incomplete'
 * - Never treat NULL as zero!
 */
export const calculateScoreMetrics = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      totalMax: 100,
      totalObtained: null,
      partialObtained: 0,
      percentage: null,
      grade: null,
      status: 'Pending',
      isValid: false,
      isComplete: false,
      hasScoresEntered: false,
      hasAnyEntered: false,
      itemCount: 0,
      enteredCount: 0,
      items: []
    };
  }

  let totalMax = 0;
  let totalObtained = 0;
  let enteredCount = 0;
  let hasValidRows = false;
  let hasAnyEntered = false;

  const processedItems = items.map((item, idx) => {
    const max = Number(item.maxScore ?? item.max_score ?? item.max ?? 0);
    if (!isNaN(max) && max > 0) {
      totalMax += max;
      hasValidRows = true;
    }

    const rawObt = item.obtainedScore ?? item.obtained_score ?? item.score;
    const isEntered = rawObt !== null && rawObt !== undefined && rawObt !== '' && !isNaN(Number(rawObt));

    let obt = null;
    let itemPercentage = null;
    let itemGrade = null;

    if (isEntered) {
      obt = Number(rawObt);
      totalObtained += obt;
      enteredCount++;
      hasAnyEntered = true;
      if (max > 0) {
        itemPercentage = Number(((obt / max) * 100).toFixed(2));
        itemGrade = getGradeFromPercentage(itemPercentage);
      }
    }

    return {
      ...item,
      maxScore: max,
      obtainedScore: obt,
      percentage: itemPercentage,
      grade: itemGrade,
      isEntered,
      rowNumber: idx + 1
    };
  });

  const itemCount = items.length;
  const isComplete = itemCount > 0 && enteredCount === itemCount;

  if (!hasValidRows || totalMax <= 0) {
    return {
      totalMax: 100,
      totalObtained: null,
      partialObtained: 0,
      percentage: null,
      grade: null,
      status: 'Pending',
      isValid: false,
      isComplete: false,
      hasScoresEntered: false,
      hasAnyEntered: false,
      itemCount,
      enteredCount: 0,
      items: processedItems
    };
  }

  if (!hasAnyEntered) {
    return {
      totalMax,
      totalObtained: null,
      partialObtained: 0,
      percentage: null,
      grade: null,
      status: 'Pending',
      isValid: false,
      isComplete: false,
      hasScoresEntered: false,
      hasAnyEntered: false,
      itemCount,
      enteredCount: 0,
      items: processedItems
    };
  }

  // If complete, calculate overall final percentage and grade
  if (isComplete) {
    const overallPercentage = Number(((totalObtained / totalMax) * 100).toFixed(2));
    const overallGrade = getGradeFromPercentage(overallPercentage);

    return {
      totalMax,
      totalObtained: Number(totalObtained.toFixed(2)),
      partialObtained: Number(totalObtained.toFixed(2)),
      percentage: overallPercentage,
      grade: overallGrade,
      status: 'Evaluated',
      isValid: true,
      isComplete: true,
      hasScoresEntered: true,
      hasAnyEntered: true,
      itemCount,
      enteredCount,
      items: processedItems
    };
  }

  // Partially entered: Mark as Incomplete. Do NOT treat missing scores as 0 or calculate failing grade!
  return {
    totalMax,
    totalObtained: null,
    partialObtained: Number(totalObtained.toFixed(2)),
    percentage: null,
    grade: null,
    status: 'Incomplete',
    isValid: false,
    isComplete: false,
    hasScoresEntered: false,
    hasAnyEntered: true,
    itemCount,
    enteredCount,
    items: processedItems
  };
};

export const scoreService = {
  /**
   * Safe data normalization helper for score history
   */
  normalizeScoreHistory(res) {
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.data?.data)) return res.data.data;
    if (res.data && typeof res.data === 'object' && !Array.isArray(res.data) && res.data.id) {
      return [res.data];
    }
    return [];
  },

  /**
   * Get all assessment periods
   */
  async getAssessmentPeriods() {
    return apiClient.request({
      endpoint: '/scores/periods.php',
      method: 'GET'
    });
  },

  /**
   * Get the active or specific period score record for a student (optionally class-specific)
   */
  async getStudentScores(studentId, periodId = null, classId = null) {
    const params = new URLSearchParams({ studentId });
    if (periodId) params.append('periodId', periodId);
    if (classId) params.append('classId', classId);

    const res = await apiClient.request({
      endpoint: `/scores/student.php?${params.toString()}`,
      method: 'GET'
    });

    if (res && res.success === false) {
      return {
        success: false,
        data: null,
        error: res.error || res.message || 'Failed to retrieve student assessment scores.'
      };
    }

    if (res && res.data) {
      return {
        ...res,
        data: {
          ...res.data,
          items: Array.isArray(res.data.items) ? res.data.items : [],
          metrics: res.data.metrics || calculateScoreMetrics(res.data.items || [])
        }
      };
    }

    return res;
  },

  /**
   * Fast summary indicator lookup for student roster table
   */
  getStudentScoresSummary(studentId, classId = null, scoresList = [], studentObj = null) {
    // 1. If explicit scoresList provided, search it
    const list = Array.isArray(scoresList) ? scoresList : [];
    if (list.length > 0) {
      const matching = list.filter(
        (s) => (s.studentId === studentId || s.student_id === studentId) && (!classId || s.classId === classId || s.class_id === classId)
      );
      if (matching.length > 0) {
        const latest = matching.sort((a, b) => new Date(b.dateRecorded || b.date_recorded || 0) - new Date(a.dateRecorded || a.date_recorded || 0))[0];
        const metrics = latest.metrics || calculateScoreMetrics(latest.items || []);
        const hasScore = latest.hasScore !== undefined
          ? Boolean(latest.hasScore)
          : (latest.totalObtained !== null && latest.totalObtained !== undefined && latest.totalScore !== null);
        const totalObtained = latest.totalObtained ?? latest.totalScore ?? latest.total_score ?? metrics.totalObtained ?? 0;
        const totalMax = latest.totalMax ?? latest.maxScore ?? latest.max_score ?? metrics.totalMax ?? 100;
        const grade = latest.grade || (hasScore ? metrics.grade : '-');
        return {
          hasScore,
          scoreText: hasScore ? `${totalObtained}/${totalMax}` : 'Not Recorded',
          grade: hasScore ? grade : null,
          percentage: hasScore ? (latest.percentage ?? metrics.percentage ?? 0) : null,
          periodName: latest.periodName || latest.period_name,
          periodId: latest.periodId || latest.period_id,
          status: latest.status || (hasScore ? 'Evaluated' : 'Pending')
        };
      }
    }

    // 2. Fall back to student object scoreSummary if available
    if (studentObj && studentObj.scoreSummary) {
      const summary = studentObj.scoreSummary;
      if (!classId || !summary.classId || summary.classId === classId) {
        return summary;
      }
    }

    // 3. Fall back to student direct properties if populated
    if (studentObj && (studentObj.scoreText && studentObj.scoreText !== 'Not Recorded')) {
      return {
        hasScore: true,
        scoreText: studentObj.scoreText,
        grade: studentObj.scoreGrade || studentObj.grade || '-',
        percentage: studentObj.scorePercentage || 0,
        status: studentObj.evaluationStatus || 'Evaluated'
      };
    }

    return {
      hasScore: false,
      scoreText: 'Not Recorded',
      grade: null,
      percentage: 0,
      status: 'Pending'
    };
  },

  /**
   * Get class-level scores summary
   */
  async getClassScoresSummary(classId = null) {
    const endpoint = classId 
      ? `/scores.php?action=roster&classId=${encodeURIComponent(classId)}`
      : '/scores.php?action=roster';
    const res = await apiClient.request({
      endpoint,
      method: 'GET'
    });
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res)) return res;
    return [];
  },

  /**
   * Get score by scoreId
   */
  async getScoreById(scoreId) {
    return apiClient.request({
      endpoint: `/scores/detail.php?id=${encodeURIComponent(scoreId)}`,
      method: 'GET'
    });
  },

  /**
   * Get complete assessment score history for a student (optionally class-specific)
   */
  async getStudentScoreHistory(studentId, classId = null) {
    const res = await apiClient.request({
      endpoint: `/scores/history.php?studentId=${encodeURIComponent(studentId)}${classId ? `&classId=${encodeURIComponent(classId)}` : ''}`,
      method: 'GET'
    });

    if (res && res.success === false) {
      return {
        success: false,
        data: [],
        error: res.error || res.message || 'Failed to retrieve assessment score history.'
      };
    }

    const rawList = this.normalizeScoreHistory(res);
    const normalized = rawList.map((record) => ({
      ...record,
      items: Array.isArray(record.items) ? record.items : [],
      metrics: record.metrics || calculateScoreMetrics(record.items || [])
    }));

    return {
      success: true,
      data: normalized
    };
  },

  /**
   * Create student scores record
   */
  async createStudentScores(studentId, scoreData) {
    return apiClient.request({
      endpoint: '/scores/create.php',
      method: 'POST',
      data: { studentId, ...scoreData }
    });
  },

  /**
   * Update student scores record
   */
  async updateStudentScores(scoreId, scoreData) {
    return apiClient.request({
      endpoint: `/scores/update.php?id=${encodeURIComponent(scoreId)}`,
      method: 'PUT',
      data: scoreData
    });
  },

  /**
   * Generate missing 5-row assessment template for a student
   */
  async generateTemplate(studentId, classId = null, periodId = null, force = false) {
    return apiClient.request({
      endpoint: '/scores.php?action=generate-template',
      method: 'POST',
      data: { studentId, classId, periodId, force }
    });
  },

  /**
   * Generate missing templates for all enrolled students
   */
  async generateMissingTemplates() {
    return apiClient.request({
      endpoint: '/scores.php?action=generate-missing',
      method: 'POST'
    });
  },

  /**
   * Create a new assessment period
   */
  async createAssessmentPeriod(periodData) {
    return apiClient.request({
      endpoint: '/scores.php?action=create-period',
      method: 'POST',
      data: periodData
    });
  },

  /**
   * Delete an assessment period
   */
  async deleteAssessmentPeriod(periodId) {
    return apiClient.request({
      endpoint: `/scores.php?action=delete-period&id=${encodeURIComponent(periodId)}`,
      method: 'DELETE'
    });
  }
};
