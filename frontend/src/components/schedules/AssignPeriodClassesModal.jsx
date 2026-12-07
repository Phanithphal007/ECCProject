import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import {
  Search,
  Check,
  Calendar,
  Clock,
  BookOpen,
  GraduationCap,
  Layers,
  AlertCircle
} from 'lucide-react';
import { useApp } from '../../context/useApp';
import { formatScheduleDays, formatScheduleTime } from '../../utils/formatters';

const AssignPeriodClassesForm = ({
  period,
  onClose
}) => {
  const { t } = useTranslation();
  const {
    classes,
    teachingPeriods,
    assignClassesToPeriod
  } = useApp();

  // Find classes currently assigned to this period
  const currentlyAssignedClassIds = useMemo(() => {
    return new Set(
      classes
        .filter((c) => c.status !== 'Archived' && (c.periodId === period.id || c.period_id === period.id))
        .map((c) => c.id)
    );
  }, [classes, period.id]);

  // Selected classes state
  const [selectedClassIds, setSelectedClassIds] = useState(() => new Set(currentlyAssignedClassIds));
  const [searchQuery, setSearchQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter available classes
  const filteredClasses = useMemo(() => {
    const activeOnly = classes.filter((c) => c.status !== 'Archived');
    if (!searchQuery.trim()) return activeOnly;
    const q = searchQuery.toLowerCase().trim();
    return activeOnly.filter((c) => {
      const matchName = c.name?.toLowerCase().includes(q);
      const matchCode = c.code?.toLowerCase().includes(q);
      const matchSub = c.subjectName?.toLowerCase().includes(q);
      const matchGrade = c.gradeLevel?.toLowerCase().includes(q);
      const matchTeacher = (c.teacherName || c.teacher)?.toLowerCase().includes(q);
      return matchName || matchCode || matchSub || matchGrade || matchTeacher;
    });
  }, [classes, searchQuery]);

  const handleToggleClass = (classId) => {
    setSelectedClassIds((prev) => {
      const next = new Set(prev);
      if (next.has(classId)) {
        next.delete(classId);
      } else {
        next.add(classId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    const next = new Set(filteredClasses.map((c) => c.id));
    setSelectedClassIds(next);
  };

  const handleDeselectAll = () => {
    setSelectedClassIds(new Set());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const classIdsArray = Array.from(selectedClassIds);
      await assignClassesToPeriod(period.id, classIdsArray);
      onClose();
    } catch {
      // Error handled via context toast
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      {/* Period Info Summary Banner */}
      <div className="p-3.5 rounded-xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/60 dark:bg-indigo-950/30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Layers size={16} />
          </div>
          <div>
            <h4 className="font-bold text-xs text-indigo-950 dark:text-indigo-200">
              {period.name}
            </h4>
            <div className="flex items-center gap-2 text-[11px] text-indigo-700/80 dark:text-indigo-300 mt-0.5">
              <span className="flex items-center gap-1">
                <Clock size={11} />
                <span>{formatScheduleTime(period.startTime, period.endTime)}</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Calendar size={11} />
                <span>{formatScheduleDays(period.days)}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold block">
            {selectedClassIds.size} {t('common.selected', 'Selected')}
          </span>
          <span className="text-[10px] text-slate-400">
            {currentlyAssignedClassIds.size} {t('schedules.previously_assigned', 'previously')}
          </span>
        </div>
      </div>

      {/* Search and Selection Helpers */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('schedules.search_classes_assign', 'Search by class name, code, subject, grade, or teacher...')}
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-800 dark:text-[#F8FAFC] text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={handleSelectAll}
            className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
          >
            {t('common.select_all', 'Select All')}
          </button>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <button
            type="button"
            onClick={handleDeselectAll}
            className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
          >
            {t('common.clear_all', 'Clear All')}
          </button>
        </div>
      </div>

      {/* Class List */}
      <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
        {filteredClasses.length === 0 ? (
          <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 dark:border-[#29364D] rounded-xl">
            <BookOpen size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-1" />
            <p className="font-semibold text-xs text-slate-600 dark:text-slate-400">
              {t('schedules.no_classes_found', 'No classes found matching search criteria.')}
            </p>
          </div>
        ) : (
          filteredClasses.map((cls) => {
            const isSelected = selectedClassIds.has(cls.id);
            const otherPeriodId = (cls.periodId || cls.period_id);
            const isAssignedToOtherPeriod = otherPeriodId && otherPeriodId !== period.id;
            const otherPeriod = isAssignedToOtherPeriod
              ? teachingPeriods.find((p) => p.id === otherPeriodId)
              : null;

            return (
              <div
                key={cls.id}
                onClick={() => handleToggleClass(cls.id)}
                className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20 shadow-xs'
                    : 'border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {/* Custom Checkbox */}
                  <div
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#151F32]'
                    }`}
                  >
                    {isSelected && <Check size={11} strokeWidth={3} />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-xs text-slate-900 dark:text-[#F8FAFC] truncate">
                        {cls.name}
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold bg-slate-100 dark:bg-[#151F32] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#29364D]">
                        {cls.code}
                      </span>
                      {cls.gradeLevel && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                          {cls.gradeLevel}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {cls.subjectName && (
                        <span className="flex items-center gap-1">
                          <GraduationCap size={12} className="text-slate-400" />
                          <span>{cls.subjectName}</span>
                        </span>
                      )}
                      <span>•</span>
                      <span>
                        {t('common.teacher', 'Teacher')}:{' '}
                        <strong className="text-slate-700 dark:text-slate-300 font-semibold">
                          {cls.teacherName || cls.teacher || t('common.unassigned', 'Unassigned')}
                        </strong>
                      </span>
                    </div>

                    {isAssignedToOtherPeriod && (
                      <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                        <AlertCircle size={11} />
                        <span>
                          {t('schedules.currently_in_period', 'Currently in')}: {otherPeriod?.name || otherPeriodId} ({t('schedules.will_be_reassigned', 'will be moved here')})
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0 text-[10px] text-slate-400">
                  {cls.days && <div>{cls.days}</div>}
                  {cls.time && <div>{cls.time}</div>}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Action Footer */}
      <div className="pt-3 border-t border-slate-100 dark:border-[#29364D] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#29364D] text-slate-700 dark:text-[#CBD5E1] font-semibold text-xs hover:bg-slate-50 dark:hover:bg-[#1E293B] transition-colors"
        >
          {t('common.cancel', 'Cancel')}
        </button>

        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
        >
          {isSubmitting ? (
            <span>{t('common.saving', 'Saving...')}</span>
          ) : (
            <>
              <Check size={14} />
              <span>
                {t('schedules.save_class_assignments', 'Save Class Assignments')} ({selectedClassIds.size})
              </span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export const AssignPeriodClassesModal = ({
  isOpen,
  onClose,
  period
}) => {
  const { t } = useTranslation();

  if (!period) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${t('schedules.assign_classes_to', 'Assign Classes to')} ${period.name}`}
      subtitle={t('schedules.assign_classes_subtitle', 'Link existing English classes to this teaching period block.')}
      size="lg"
    >
      <AssignPeriodClassesForm period={period} onClose={onClose} />
    </Modal>
  );
};

