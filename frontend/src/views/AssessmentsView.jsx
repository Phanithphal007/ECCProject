import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Plus, Calendar, Users, Award, ArrowRight } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { useApp } from '../context/useApp';
import { scoreService } from '../services/scoreService';

export const AssessmentsView = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { students = [], addToast } = useApp();
  const [assessments, setAssessments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newGrade, setNewGrade] = useState('Grade 4');

  const loadAssessments = async () => {
    setIsLoading(true);
    try {
      const res = await scoreService.getAssessmentPeriods();
      const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      setAssessments(list);
    } catch (err) {
      console.warn('Could not load assessment periods from MySQL:', err);
      setAssessments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAssessments();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      const res = await scoreService.createAssessmentPeriod({
        name: newTitle.trim(),
        nameKhmer: newTitle.trim(),
        academicYear: '2026-2027',
        grade: newGrade,
        isCurrent: assessments.length === 0
      });
      if (res && res.success === false) {
        throw new Error(res.error || 'Could not create assessment period.');
      }
      const created = res?.data || {
        id: `ASM-${Date.now().toString().slice(-4)}`,
        name: newTitle.trim(),
        academicYear: '2026-2027',
        isCurrent: assessments.length === 0,
        status: 'Scheduled'
      };
      setAssessments((prev) => [created, ...prev]);
      setIsOpen(false);
      setNewTitle('');
      addToast({
        type: 'success',
        title: t('assessments.toast_created_title', 'Assessment Created'),
        message: `${created.name} ${t('assessments.toast_created_msg', 'has been registered.')}`
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Creation Failed',
        message: err?.response?.data?.error || err?.message || 'Failed to save assessment period.'
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-7xl mx-auto"
    >
      <PageHeader
        title={t('assessments.title')}
        subtitle={t('assessments.subtitle')}
      >
        <button
          onClick={() => setIsOpen(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer w-full sm:w-auto"
        >
          <Plus size={15} />
          <span>{t('assessments.record_button')}</span>
        </button>
      </PageHeader>

      {assessments.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#111C32]">
          <Award size={32} className="mx-auto text-slate-400 mb-2" />
          <h4 className="font-bold text-slate-800 dark:text-white text-sm">No Assessment Periods Found</h4>
          <p className="text-xs text-slate-500 mt-1">There are currently no active evaluation terms or test periods recorded in the database.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assessments.map((asm) => (
            <div
              key={asm.id}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="min-w-0 pr-2">
                    <span className="font-semibold text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-100 dark:border-indigo-800">
                      {asm.academicYear || asm.grade || 'Academic Term'}
                    </span>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-[#F8FAFC] mt-2 leading-snug">
                      {asm.name || asm.title}
                    </h3>
                    {asm.nameKhmer && (
                      <p className="text-xs text-slate-500 font-khmer mt-0.5">{asm.nameKhmer}</p>
                    )}
                  </div>
                  <StatusBadge status={asm.isCurrent ? 'Active' : (asm.status || 'Scheduled')} size="sm" />
                </div>

                <div className="py-2 text-xs text-slate-500 dark:text-[#94A3B8] space-y-1">
                  <p className="flex items-center gap-1.5">
                    <Calendar size={13} className="text-slate-400" />
                    <span>{t('common.date', 'Term Period')}: {asm.date || asm.academicYear || 'Current Term'}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users size={13} className="text-slate-400" />
                    <span>{t('assessments.tested_students', 'Evaluated Candidates')}: {asm.testedStudents ?? 0} / {asm.totalStudents ?? students.length} {t('common.student', 'Students')}</span>
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#29364D] flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-[#94A3B8] flex items-center gap-1">
                  <Award size={13} className="text-indigo-600 dark:text-indigo-400" />
                  <span>
                    {t('assessments.avg_score', 'Average Score')}: <strong className="text-slate-800 dark:text-[#F8FAFC]">{asm.avgScore !== null && asm.avgScore !== undefined ? `${asm.avgScore}%` : 'Pending'}</strong>
                  </span>
                </span>
                <button
                  onClick={() => {
                    const firstStudentId = students[0]?.id || 'STU-1020';
                    navigate(`/admin/students/${firstStudentId}/scores?periodId=${asm.id}`);
                  }}
                  className="min-h-[44px] px-3 py-1.5 text-indigo-600 dark:text-indigo-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Gradebook</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t('assessments.modal_record_title')}
        description={t('assessments.modal_record_sub')}
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
              {t('assessments.asm_title_label')}
            </label>
            <input
              type="text"
              required
              placeholder={t('assessments.asm_title_placeholder')}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-[#CBD5E1] mb-1">
              {t('assessments.target_grade_label')}
            </label>
            <select
              value={newGrade}
              onChange={(e) => setNewGrade(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] text-slate-900 dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'].map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="pt-3 flex flex-col-reverse sm:flex-row justify-end gap-2 border-t border-slate-100 dark:border-[#29364D]">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-slate-500 dark:text-[#94A3B8] font-semibold hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors cursor-pointer"
            >
              {t('assessments.schedule_button')}
            </button>
          </div>
        </form>
      </Modal>
    </motion.div>
  );
};
