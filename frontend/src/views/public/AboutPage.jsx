import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Target,
  Compass,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Users,
  HeartHandshake,
} from 'lucide-react';
import { publicAsset, ECC_MEDIA } from '../../utils/publicAsset';
import { OFFICIAL_INSTITUTION as INSTITUTION } from '../../constants/institution';

export const AboutPage = () => {
  const { t } = useTranslation();

  return (
    <div className="space-y-16 sm:space-y-24 py-10 sm:py-16">
      {/* 1. Header Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
          <Sparkles size={13} /> {INSTITUTION.englishName}
        </span>
        <h1 className="text-[clamp(1.85rem,4vw,3.1rem)] font-black text-slate-900 dark:text-white tracking-tight leading-tight">
          Empowering Confident English Communication
        </h1>
        <p className="text-sm sm:text-base font-siemreap font-semibold text-indigo-600 dark:text-indigo-400">
          {INSTITUTION.khmerName}
        </p>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-3xl mx-auto leading-relaxed">
          English for Communication Centre focuses on practical speaking, listening, reading, and writing skills in a supportive classroom environment where students build steady confidence and measurable academic progress.
        </p>
        <p className="text-xs sm:text-sm font-siemreap text-slate-500 dark:text-slate-400">
          {t('publicSite.brand.motto', 'រៀនទីនេះ ចេះទីនេះ ទំនាក់ទំនងគ្រប់ទីកន្លែង')}
        </p>
      </section>

      {/* 2. Mission & Vision */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          <div className="p-7 sm:p-8 rounded-3xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
              <Target size={26} />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Our Mission</h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              To provide structured, accessible English language instruction that helps learners develop clear communication, active classroom habits, and lasting confidence in both academic and everyday settings.
            </p>
          </div>

          <div className="p-7 sm:p-8 rounded-3xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <Compass size={26} />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Our Vision</h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              To cultivate a welcoming learning community guided by our motto — learn here, master here, communicate everywhere — equipping learners to express themselves clearly wherever their studies and careers lead.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Teaching Philosophy */}
      <section className="bg-slate-100/70 dark:bg-[#0E1626] py-14 sm:py-16 border-y border-slate-200 dark:border-[#1E293B]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Pedagogical Approach
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Our Core Learning Principles
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                1
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Active Practice Every Lesson
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Students practice writing, reading, daily conversation, and weekly dialogue in class so English becomes a living communication skill rather than rote memorization.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                2
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Structured Five-Part Assessment
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Progress is tracked transparently across attendance, daily conversation, weekly conversation, speaking evaluations, and final exams with clear individual and overall grades.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4338CA] dark:text-indigo-400 flex items-center justify-center font-bold">
                3
              </div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Connected Parent &amp; Student Portals
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                ECC EduManage keeps families informed with organized class schedules, attendance logs, homework assignments, and bilingual progress records.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Real Learning & Community Visuals (Photos 2 & 3) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-5 space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <HeartHandshake size={15} /> Authentic ECC Environment
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Real Learning and Community Spirit
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Learning at English for Communication Centre brings students together in focused classroom study and supportive community interactions that build practical fluency.
            </p>

            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 pt-2">
              <li className="flex items-start gap-2">
                <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                <span>Focused notebook practice and teacher-guided English lessons</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                <span>Supportive bilingual environment in both English and Khmer</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                <span>Meaningful community connections that encourage confident speaking</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-[#29364D] shadow-md bg-white dark:bg-[#111C32]">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src={publicAsset(ECC_MEDIA.classroomLearning02.path)}
                  alt={t(ECC_MEDIA.classroomLearning02.altKey, ECC_MEDIA.classroomLearning02.defaultAlt)}
                  width={ECC_MEDIA.classroomLearning02.width}
                  height={ECC_MEDIA.classroomLearning02.height}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-center"
                />
              </div>
              <p className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Students practicing English writing and class exercises
              </p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-[#29364D] shadow-md bg-white dark:bg-[#111C32]">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src={publicAsset(ECC_MEDIA.communityEvent.path)}
                  alt={t(ECC_MEDIA.communityEvent.altKey, ECC_MEDIA.communityEvent.defaultAlt)}
                  width={ECC_MEDIA.communityEvent.width}
                  height={ECC_MEDIA.communityEvent.height}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <p className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Community gathering and formal connections
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Community Showcase & Portrait Card (Photos 4 & 5 — zero unverified titles) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Users size={15} /> {t('publicSite.team.eyebrow', 'Our Community')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            {t('publicSite.team.title', 'Meet Our Community')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t('publicSite.team.description')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 rounded-3xl overflow-hidden bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm flex flex-col">
            <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
              <img
                src={publicAsset(ECC_MEDIA.teamGroup.path)}
                alt={t(ECC_MEDIA.teamGroup.altKey, ECC_MEDIA.teamGroup.defaultAlt)}
                width={ECC_MEDIA.teamGroup.width}
                height={ECC_MEDIA.teamGroup.height}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="p-6 space-y-1.5">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {t('publicSite.team.groupCardTitle', 'Together at ECC')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('publicSite.team.groupCardDesc')}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm p-6 sm:p-8 flex flex-col items-center text-center justify-between gap-5">
            <div className="w-full max-w-[230px] mx-auto">
              <div className="aspect-[4/5] w-full rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border-2 border-indigo-100 dark:border-indigo-900/60 shadow-md">
                <img
                  src={publicAsset(ECC_MEDIA.professionalPortrait.path)}
                  alt={t(ECC_MEDIA.professionalPortrait.altKey, ECC_MEDIA.professionalPortrait.defaultAlt)}
                  width={ECC_MEDIA.professionalPortrait.width}
                  height={ECC_MEDIA.professionalPortrait.height}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                {INSTITUTION.englishName}
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {t('publicSite.team.portraitCardTitle', 'Dedicated to Communication')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('publicSite.team.portraitCardDesc')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Bottom Navigation CTAs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="p-8 sm:p-10 rounded-3xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 space-y-4">
          <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Ready to Explore Our English Programs?
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
            Browse our current course catalog or submit an online inquiry to connect with our academic office.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/courses"
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs inline-flex items-center gap-2 transition-colors"
            >
              <span>View All Courses</span>
              <ArrowRight size={14} />
            </Link>
            <Link
              to="/enrollment"
              className="min-h-[44px] px-6 py-2.5 rounded-xl border border-slate-300 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#29364D] text-slate-800 dark:text-white font-semibold text-xs inline-flex items-center gap-2 transition-colors"
            >
              <span>Inquire Enrollment</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
