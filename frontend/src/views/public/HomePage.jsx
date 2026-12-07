import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Users,
  ShieldCheck,
  Sparkles,
  GraduationCap,
  HeartHandshake,
  ClipboardCheck,
  Languages,
  Star,
} from 'lucide-react';
import { courseService } from '../../services/courseService';
import { publicAsset, ECC_MEDIA } from '../../utils/publicAsset';
import { OFFICIAL_INSTITUTION as INSTITUTION } from '../../constants/institution';

export const HomePage = () => {
  const { t } = useTranslation();
  const [courses, setCourses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    courseService
      .getCourses()
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : data?.data || [];
        setCourses(list);
      })
      .catch(() => {
        if (active) setCourses([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const validCourses = Array.isArray(courses) ? courses : [];
  const featured = validCourses.filter((c) => c?.featured);
  const displayedCourses = (featured.length > 0 ? featured : validCourses).slice(0, 4);
  const fallbackCourseImage = publicAsset(ECC_MEDIA.classroomLearning01.path);

  return (
    <div className="space-y-16 sm:space-y-24 pb-16">
      {/* 1. HERO SECTION — Integrates Photo 1 (classroom-learning-01.webp) */}
      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/75 via-white to-slate-50 dark:from-[#0E1729] dark:via-[#111C32] dark:to-[#0B1120] pt-10 sm:pt-16 lg:pt-20 pb-14 sm:pb-20 border-b border-slate-200/60 dark:border-[#1E293B]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Left Content */}
            <div className="lg:col-span-6 xl:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-100/80 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                <Sparkles size={14} className="text-amber-500 shrink-0" />
                <span>{t('publicSite.hero.badge', INSTITUTION.englishName)}</span>
              </div>

              <h1 className="text-[clamp(2rem,4.5vw,3.6rem)] font-black text-slate-900 dark:text-white tracking-tight leading-[1.15]">
                {t('publicSite.hero.headlineStart', 'Unlock Confident')}{' '}
                <span className="bg-gradient-to-r from-[#4338CA] to-[#4F46E5] bg-clip-text text-transparent">
                  {t('publicSite.hero.headlineAccent', 'English')}
                </span>{' '}
                {t('publicSite.hero.headlineEnd', 'for Every Future')}
              </h1>

              <p className="text-sm sm:text-base lg:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                {t('publicSite.hero.description')}
              </p>

              <p className="text-xs sm:text-sm font-siemreap font-semibold text-indigo-700 dark:text-indigo-300">
                {t('publicSite.brand.motto', 'រៀនទីនេះ ចេះទីនេះ ទំនាក់ទំនងគ្រប់ទីកន្លែង')}
              </p>

              <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3">
                <Link
                  to="/courses"
                  className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{t('publicSite.hero.exploreCourses', 'Explore Courses')}</span>
                  <ArrowRight size={16} />
                </Link>

                <Link
                  to="/enrollment"
                  className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-2xl border border-slate-200 dark:border-[#29364D] bg-white dark:bg-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#29364D] text-slate-800 dark:text-white font-bold text-sm shadow-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{t('publicSite.hero.inquireEnrollment', 'Inquire Enrollment')}</span>
                </Link>
              </div>

              {/* Authentic Program Pillars (No fabricated metrics) */}
              <div className="pt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-200/90 dark:border-[#29364D] text-left">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <BookOpen size={17} />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {t('publicSite.hero.pillar1Title', 'Structured Levels')}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('publicSite.hero.pillar1Desc', 'Progressive classes by ability')}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Languages size={17} />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {t('publicSite.hero.pillar2Title', 'Bilingual Guidance')}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('publicSite.hero.pillar2Desc', 'English & Khmer support')}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <ClipboardCheck size={17} />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {t('publicSite.hero.pillar3Title', 'Tracked Progress')}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('publicSite.hero.pillar3Desc', 'Attendance & five-part scoring')}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Right Visual — LCP Image with fetchPriority="high" (no loading="lazy") */}
            <div className="lg:col-span-6 xl:col-span-5 relative">
              <div className="relative mx-auto max-w-xl lg:max-w-none">
                <div
                  aria-hidden="true"
                  className="absolute -inset-2 bg-gradient-to-tr from-[#4338CA]/25 via-[#4F46E5]/20 to-indigo-400/20 rounded-3xl blur-xl opacity-80 dark:opacity-50"
                />
                <div className="relative rounded-3xl overflow-hidden border border-slate-200/90 dark:border-[#29364D] shadow-2xl bg-white dark:bg-[#111C32]">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <img
                      src={publicAsset(ECC_MEDIA.classroomLearning01.path)}
                      alt={t(ECC_MEDIA.classroomLearning01.altKey, ECC_MEDIA.classroomLearning01.defaultAlt)}
                      width={ECC_MEDIA.classroomLearning01.width}
                      height={ECC_MEDIA.classroomLearning01.height}
                      fetchPriority="high"
                      decoding="async"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                  <div className="p-4 sm:p-5 bg-white dark:bg-[#111C32] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {t('publicSite.hero.cardCaption', 'Active Classroom Learning')}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {t('publicSite.hero.cardSubcaption', 'Practical English communication every session')}
                      </p>
                    </div>
                    <span className="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800">
                      ECC
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. AUTHENTIC ECC LEARNING EXPERIENCE — Integrates Photo 2 (classroom-learning-02.webp) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6">
            <div className="rounded-3xl overflow-hidden border border-slate-200/90 dark:border-[#29364D] shadow-xl bg-white dark:bg-[#111C32]">
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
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
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <span className="inline-block text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              {t('publicSite.learning.eyebrow', 'Authentic Classroom Experience')}
            </span>

            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                {t('publicSite.learning.title', 'Real Learning. Real Progress.')}
              </h2>
              <p className="text-sm sm:text-base font-siemreap font-semibold text-indigo-600 dark:text-indigo-400">
                {t('publicSite.learning.khmerSubtitle', 'ការសិក្សាពិតប្រាកដ វឌ្ឍនភាពពិតប្រាកដ')}
              </p>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('publicSite.learning.description')}
            </p>

            <div className="space-y-3 pt-1">
              {[
                {
                  icon: BookOpen,
                  title: t('publicSite.learning.point1Title', 'Consistent Daily Practice'),
                  desc: t('publicSite.learning.point1Desc'),
                },
                {
                  icon: ClipboardCheck,
                  title: t('publicSite.learning.point2Title', 'Clear Five-Category Evaluation'),
                  desc: t('publicSite.learning.point2Desc'),
                },
                {
                  icon: ShieldCheck,
                  title: t('publicSite.learning.point3Title', 'Connected Family & Student Portals'),
                  desc: t('publicSite.learning.point3Desc'),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/80 dark:border-[#29364D]"
                  >
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2">
              <Link
                to="/courses"
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
              >
                <span>{t('publicSite.learning.cta', 'Explore Our Curriculum')}</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. POPULAR ENGLISH COURSES (Live API via courseService) */}
      <section className="bg-slate-100/70 dark:bg-[#0E1626] py-14 sm:py-20 border-y border-slate-200/70 dark:border-[#1E293B]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {t('publicSite.courses.eyebrow', 'Academic Programs')}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                {t('publicSite.courses.title', 'Popular English Courses')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl">
                {t('publicSite.courses.description')}
              </p>
            </div>
            <Link
              to="/courses"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
            >
              <span>
                {t('publicSite.courses.viewAll', 'View All Courses')}
                {validCourses.length > 0 ? ` (${validCourses.length})` : ''}
              </span>
              <ArrowRight size={14} />
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[1, 2, 3, 4].map((slot) => (
                <div
                  key={slot}
                  className="h-80 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/80 dark:border-[#29364D]"
                />
              ))}
            </div>
          ) : displayedCourses.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-[#111C32] border border-slate-200/80 dark:border-[#29364D] text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t('publicSite.courses.empty', 'Courses will appear here once published by our academic office.')}
              </p>
              <Link
                to="/enrollment"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
              >
                <span>{t('publicSite.hero.inquireEnrollment', 'Inquire Enrollment')}</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {displayedCourses.map((crs) => (
                <article
                  key={crs.id}
                  className="bg-white dark:bg-[#111C32] rounded-2xl border border-slate-200/90 dark:border-[#29364D] shadow-xs overflow-hidden flex flex-col justify-between hover:shadow-lg transition-shadow"
                >
                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
                        src={crs.image || fallbackCourseImage}
                        alt={crs.name}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = fallbackCourseImage;
                        }}
                        className="w-full h-full object-cover"
                      />
                      {(crs.badge || crs.category) && (
                        <div className="absolute top-2.5 left-2.5">
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-600/90 text-white text-[11px] font-bold shadow-xs">
                            {crs.badge || crs.category}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>{crs.level}</span>
                        {crs.rating ? (
                          <span className="flex items-center gap-1 text-amber-500 font-bold">
                            <Star size={13} fill="currentColor" />
                            <span>{crs.rating}</span>
                          </span>
                        ) : null}
                      </div>

                      <h3 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
                        {crs.name}
                      </h3>
                      {crs.nameKhmer && (
                        <p className="text-[11px] font-siemreap text-indigo-600 dark:text-indigo-400 font-semibold">
                          {crs.nameKhmer}
                        </p>
                      )}

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed pt-1">
                        {crs.description}
                      </p>
                    </div>
                  </div>

                  <div className="p-5 pt-4 border-t border-slate-100 dark:border-[#1E293B] mt-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                        Tuition
                      </span>
                      <span className="text-lg font-black text-slate-900 dark:text-white">
                        ${crs.monthlyPrice}
                        <span className="text-xs font-normal text-slate-400">/mo</span>
                      </span>
                    </div>

                    <Link
                      to={`/courses/${crs.id}`}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs inline-flex items-center gap-1 transition-colors"
                    >
                      <span>{t('publicSite.courses.viewDetails', 'Details')}</span>
                      <ArrowRight size={13} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. COMMUNITY & CONNECTIONS — Integrates Photo 3 (community-event.webp) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1 space-y-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <HeartHandshake size={15} />
              <span>{t('publicSite.community.eyebrow', 'Community & Connections')}</span>
            </span>

            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                {t('publicSite.community.title', 'Building Meaningful Connections Through English')}
              </h2>
              <p className="text-sm sm:text-base font-siemreap font-semibold text-indigo-600 dark:text-indigo-400">
                {t('publicSite.community.khmerSubtitle', 'សហគមន៍ និងការតភ្ជាប់')}
              </p>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('publicSite.community.description')}
            </p>

            <ul className="space-y-2.5 pt-1">
              {[
                t('publicSite.community.point1'),
                t('publicSite.community.point2'),
                t('publicSite.community.point3'),
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  <CheckCircle2 size={17} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2">
              <Link
                to="/about"
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition-colors"
              >
                <span>{t('publicSite.community.cta', 'Learn More About ECC')}</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="rounded-3xl overflow-hidden border border-slate-200/90 dark:border-[#29364D] shadow-xl bg-white dark:bg-[#111C32]">
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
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
            </div>
          </div>
        </div>
      </section>

      {/* 5. MEET OUR COMMUNITY & PORTRAIT FEATURE — Integrates Photo 4 (team-group.webp) & Photo 5 (professional-portrait.webp) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12 space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Users size={15} />
            <span>{t('publicSite.team.eyebrow', 'Our Community')}</span>
          </span>
          <h2 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            {t('publicSite.team.title', 'Meet Our Community')}
          </h2>
          <p className="text-sm font-siemreap font-semibold text-indigo-600 dark:text-indigo-400">
            {t('publicSite.team.khmerSubtitle', 'ជួបជាមួយសហគមន៍របស់យើង')}
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {t('publicSite.team.description')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Group Photograph Card (Photo 4) */}
          <article className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm overflow-hidden flex flex-col">
            <div className="aspect-[4/3] sm:aspect-[16/11] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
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
            <div className="p-6 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {t('publicSite.team.groupCardTitle', 'Together at ECC')}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t('publicSite.team.groupCardDesc')}
                </p>
              </div>
              <div>
                <Link
                  to="/teachers"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <span>{t('publicSite.team.viewTeachers', 'View Teaching Directory')}</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          </article>

          {/* Clean Portrait Feature Card (Photo 5 — no invented names or roles) */}
          <article className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#111C32] border border-slate-200/90 dark:border-[#29364D] shadow-sm p-6 sm:p-8 flex flex-col items-center text-center justify-between gap-5">
            <div className="w-full max-w-[240px] mx-auto">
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
                {t('publicSite.team.portraitCardSubtitle', INSTITUTION.englishName)}
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {t('publicSite.team.portraitCardTitle', 'Dedicated to Communication')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('publicSite.team.portraitCardDesc')}
              </p>
            </div>

            <p className="text-xs font-siemreap font-semibold text-indigo-600 dark:text-indigo-400 pt-2 border-t border-slate-100 dark:border-slate-800 w-full">
              {t('publicSite.brand.motto', 'រៀនទីនេះ ចេះទីនេះ ទំនាក់ទំនងគ្រប់ទីកន្លែង')}
            </p>
          </article>
        </div>
      </section>

      {/* 6. CALL TO ACTION BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-[#0F172A] text-white p-8 sm:p-14 shadow-2xl relative overflow-hidden">
          <div className="absolute -right-10 -bottom-10 opacity-10 pointer-events-none" aria-hidden="true">
            <GraduationCap size={260} />
          </div>

          <div className="relative max-w-2xl space-y-4">
            <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-indigo-200 text-xs font-bold border border-white/20">
              {INSTITUTION.englishName}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
              {t('publicSite.cta.title', 'Ready to Start Your English Learning Journey?')}
            </h2>
            <p className="text-xs sm:text-sm text-indigo-200 leading-relaxed">
              {t('publicSite.cta.description')}
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <Link
                to="/enrollment"
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-white text-indigo-900 hover:bg-slate-100 font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <span>{t('publicSite.cta.applyNow', 'Inquire Enrollment')}</span>
                <ArrowRight size={15} />
              </Link>
              <Link
                to="/pricing"
                className="min-h-[46px] px-6 py-2.5 rounded-xl border border-white/30 hover:bg-white/10 text-white font-bold text-xs flex items-center justify-center transition-colors"
              >
                <span>{t('publicSite.cta.viewPricing', 'View Tuition & Fees')}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
