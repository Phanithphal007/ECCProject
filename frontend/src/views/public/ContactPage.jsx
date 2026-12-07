import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Send,
  MessageSquare,
  CheckCircle2,
  BookOpen,
  ArrowRight,
  LogIn,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { courseService } from '../../services/courseService';
import { publicAsset, ECC_MEDIA } from '../../utils/publicAsset';
import { OFFICIAL_INSTITUTION as INSTITUTION } from '../../constants/institution';

export const ContactPage = () => {
  const { t } = useTranslation();
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    subject: 'General Inquiry',
    message: '',
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await courseService.submitEnrollmentInquiry({
        parentName: formData.name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        childName: formData.name.trim(),
        courseName: formData.subject,
        notes: formData.message.trim(),
      });

      if (res && res.success === false) {
        throw new Error(res.error || res.message || 'Could not submit your message. Please try again.');
      }

      const payload = res?.data || res || {};
      setResult({
        inquiryId: payload.inquiryId || payload.id || null,
        message:
          payload.message ||
          `Thank you for reaching out, ${formData.name.trim()}. Your message has been recorded for our academic office.`,
      });
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          'Unable to send your message right now. Please try again shortly.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-14 sm:space-y-16 py-10 sm:py-16">
      {/* 1. Header Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50">
          <MessageSquare size={14} /> Get in Touch
        </span>
        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight">
          Contact {INSTITUTION.englishName}
        </h1>
        <p className="text-sm font-siemreap font-semibold text-indigo-600 dark:text-indigo-400">
          {INSTITUTION.khmerName}
        </p>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
          Have questions about our English curriculum, schedules, or enrollment? Send a message directly to our academic office below.
        </p>
      </section>

      {/* 2. Main Contact Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Official ECC Identity & Quick Paths */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-3xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm overflow-hidden">
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <img
                  src={publicAsset(ECC_MEDIA.classroomLearning01.path)}
                  alt={t(ECC_MEDIA.classroomLearning01.altKey, ECC_MEDIA.classroomLearning01.defaultAlt)}
                  width={ECC_MEDIA.classroomLearning01.width}
                  height={ECC_MEDIA.classroomLearning01.height}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-center"
                />
              </div>

              <div className="p-6 sm:p-7 space-y-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {INSTITUTION.englishName}
                  </h2>
                  <p className="text-xs font-siemreap text-indigo-600 dark:text-indigo-400 mt-0.5">
                    {INSTITUTION.khmerName}
                  </p>
                </div>

                <p className="inline-flex items-center gap-1.5 text-xs font-siemreap text-slate-600 dark:text-slate-300">
                  <Sparkles size={14} className="text-amber-500 shrink-0" />
                  <span>{t('publicSite.brand.motto', 'រៀនទីនេះ ចេះទីនេះ ទំនាក់ទំនងគ្រប់ទីកន្លែង')}</span>
                </p>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <Link
                    to="/enrollment"
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <BookOpen size={15} />
                    <span>Online Enrollment Inquiry</span>
                    <ArrowRight size={14} />
                  </Link>

                  <Link
                    to="/courses"
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Explore English Courses</span>
                  </Link>

                  <Link
                    to="/login"
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <LogIn size={14} />
                    <span>Portal Sign In (Admin / Parent / Student)</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Interactive Message Form connected to real backend inquiry API */}
          <div className="lg:col-span-7">
            <div className="p-6 sm:p-10 rounded-3xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm">
              {result ? (
                <div className="py-10 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                    <CheckCircle2 size={36} />
                  </div>
                  <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                    Inquiry Received
                  </h3>
                  {result.inquiryId && (
                    <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Reference: #{result.inquiryId}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                    {result.message}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setFormData({
                        name: '',
                        phone: '',
                        email: '',
                        subject: 'General Inquiry',
                        message: '',
                      });
                    }}
                    className="mt-4 min-h-[44px] px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    Send Us a Message
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Your inquiry is recorded directly in ECC EduManage for our academic team to follow up.
                  </p>

                  {error && (
                    <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Your Full Name *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        placeholder="Enter your full name"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0B1120] text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Contact Phone Number *
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        required
                        placeholder="Enter phone number"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0B1120] text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email Address (Optional)
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        placeholder="name@example.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0B1120] text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="contact-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Inquiry Topic
                      </label>
                      <select
                        id="contact-subject"
                        value={formData.subject}
                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0B1120] text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option>General Inquiry</option>
                        <option>Course Admissions &amp; Tuition</option>
                        <option>Level Placement Inquiry</option>
                        <option>Schedule Consultation</option>
                        <option>Feedback or Suggestion</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Message / Questions *
                    </label>
                    <textarea
                      id="contact-message"
                      required
                      rows={4}
                      placeholder="Share your questions regarding courses, levels, or schedules..."
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0B1120] text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 transition-colors"
                  >
                    {loading ? (
                      <span>Sending message...</span>
                    ) : (
                      <>
                        <Send size={15} /> Send Message to ECC
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
