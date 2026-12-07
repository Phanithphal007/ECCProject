import { useState } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  GraduationCap,
  Menu,
  X,
  LogIn,
  LayoutDashboard,
  BookOpen,
  ArrowRight,
  Mail,
  Sparkles,
} from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { useAuth } from '../context/AuthContext';
import { publicAsset, ECC_BRAND_LOGO_PATH } from '../utils/publicAsset';
import { OFFICIAL_INSTITUTION as INSTITUTION } from '../constants/institution';

export const PublicLayout = ({ children }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const { isAuthenticated, user, role } = useAuth();
  const [menuOpenPath, setMenuOpenPath] = useState(null);
  const [logoError, setLogoError] = useState(false);

  const isLoggedIn = Boolean(isAuthenticated && user && role);
  const mobileMenuOpen = menuOpenPath === location.pathname;
  const closeMobileMenu = () => setMenuOpenPath(null);
  const toggleMobileMenu = () =>
    setMenuOpenPath((prev) => (prev === location.pathname ? null : location.pathname));

  const getDashboardPath = () => {
    if (role === 'parent') return '/parent/dashboard';
    if (role === 'student') return '/student/dashboard';
    return '/admin/dashboard';
  };

  const getPortalLabel = () => {
    if (role === 'parent') return t('publicSite.nav.parentPortal', 'Parent Portal');
    if (role === 'student') return t('publicSite.nav.studentPortal', 'Student Portal');
    return t('publicSite.nav.adminPortal', 'Admin Portal');
  };

  const navLinks = [
    { to: '/', label: t('publicSite.nav.home', 'Home') },
    { to: '/about', label: t('publicSite.nav.about', 'About ECC') },
    { to: '/courses', label: t('publicSite.nav.courses', 'Courses') },
    { to: '/pricing', label: t('publicSite.nav.pricing', 'Tuition & Fees') },
    { to: '/teachers', label: t('publicSite.nav.teachers', 'Teachers') },
    { to: '/contact', label: t('publicSite.nav.contact', 'Contact') },
  ];

  const isLinkActive = (to) => {
    if (to === '/') return location.pathname === '/';
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-[#F8FAFC] flex flex-col overflow-x-clip transition-colors duration-200">
      {/* Top Official Identity Banner */}
      <div className="bg-indigo-950 text-indigo-100 text-[11px] py-1.5 px-4 sm:px-8 border-b border-indigo-900/80">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <span className="font-siemreap font-medium tracking-wide truncate">
            {INSTITUTION.khmerName}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-indigo-200 font-siemreap">
            <Sparkles size={12} className="text-amber-300 shrink-0" />
            <span>{t('publicSite.brand.motto', 'រៀនទីនេះ ចេះទីនេះ ទំនាក់ទំនងគ្រប់ទីកន្លែង')}</span>
          </span>
        </div>
      </div>

      {/* Main Public Header */}
      <header className="sticky top-0 z-40 min-h-[4.5rem] bg-white/95 dark:bg-[#111C32]/95 backdrop-blur-md border-b border-slate-200/90 dark:border-[#29364D] px-4 sm:px-8">
        <div className="max-w-7xl mx-auto h-[4.5rem] flex items-center justify-between gap-3">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-3 group shrink-0 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#4338CA] to-[#4F46E5] flex items-center justify-center text-white shadow-md shadow-indigo-600/20 overflow-hidden shrink-0">
              {!logoError ? (
                <img
                  src={publicAsset(ECC_BRAND_LOGO_PATH)}
                  alt={INSTITUTION.englishName}
                  width={40}
                  height={40}
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-cover bg-white"
                />
              ) : (
                <GraduationCap size={22} />
              )}
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white font-heading block leading-none truncate">
                {t('publicSite.brand.shortName', 'ECC EduManage')}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block mt-0.5 truncate max-w-[165px] sm:max-w-none">
                {INSTITUTION.englishName}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 xl:gap-1.5 text-xs font-semibold">
            {navLinks.map((link) => {
              const active = isLinkActive(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3.5 py-2 rounded-xl transition-colors ${
                    active
                      ? 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher />
            <LanguageSwitcher />

            {isLoggedIn ? (
              <Link
                to={getDashboardPath()}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors"
              >
                <LayoutDashboard size={14} />
                <span>{getPortalLabel()}</span>
              </Link>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  to="/login"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <LogIn size={14} />
                  <span>{t('publicSite.nav.signIn', 'Sign In')}</span>
                </Link>
                <Link
                  to="/enrollment"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors inline-flex items-center gap-1.5"
                >
                  <BookOpen size={14} />
                  <span>{t('publicSite.nav.enrollNow', 'Enroll Now')}</span>
                </Link>
              </div>
            )}

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={toggleMobileMenu}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden w-11 h-11 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation Menu */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden bg-white dark:bg-[#111C32] border-b border-slate-200 dark:border-[#29364D] px-5 py-4 space-y-1.5 shadow-xl"
        >
          {navLinks.map((link) => {
            const active = isLinkActive(link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={closeMobileMenu}
                className={`block min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
            {isLoggedIn ? (
              <Link
                to={getDashboardPath()}
                onClick={closeMobileMenu}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                <LayoutDashboard size={15} />
                <span>{getPortalLabel()}</span>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={closeMobileMenu}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white text-xs font-semibold"
                >
                  <LogIn size={15} />
                  <span>{t('publicSite.nav.signIn', 'Sign In')}</span>
                </Link>
                <Link
                  to="/enrollment"
                  onClick={closeMobileMenu}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                >
                  <BookOpen size={15} />
                  <span>{t('publicSite.nav.enrollNow', 'Enroll Now')}</span>
                </Link>
              </>
            )}
          </div>
        </nav>
      )}

      {/* Main Page Body */}
      <main className="flex-1">
        {children ?? <Outlet />}
      </main>

      {/* Comprehensive Public Footer */}
      <footer className="bg-slate-900 text-slate-300 pt-14 pb-8 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-12 border-b border-slate-800">
            {/* Brand & Official Institution Info */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold overflow-hidden shrink-0">
                  {!logoError ? (
                    <img
                      src={publicAsset(ECC_BRAND_LOGO_PATH)}
                      alt={INSTITUTION.englishName}
                      width={44}
                      height={44}
                      loading="lazy"
                      decoding="async"
                      onError={() => setLogoError(true)}
                      className="w-full h-full object-cover bg-white"
                    />
                  ) : (
                    <GraduationCap size={24} />
                  )}
                </div>
                <div>
                  <h3 className="font-extrabold text-base sm:text-lg text-white leading-snug">
                    {INSTITUTION.englishName}
                  </h3>
                  <p className="text-xs font-siemreap text-indigo-300 mt-0.5">
                    {INSTITUTION.khmerName}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed max-w-md">
                {t('publicSite.footer.description')}
              </p>

              <p className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700/80 text-xs font-siemreap text-indigo-200">
                <Sparkles size={13} className="text-amber-400 shrink-0" />
                <span>{t('publicSite.brand.motto', 'រៀនទីនេះ ចេះទីនេះ ទំនាក់ទំនងគ្រប់ទីកន្លែង')}</span>
              </p>
            </div>

            {/* Quick Links */}
            <div className="lg:col-span-2">
              <h4 className="font-bold text-xs uppercase tracking-wider text-white mb-4">
                {t('publicSite.footer.programsHeading', 'Quick Links')}
              </h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li>
                  <Link to="/" className="hover:text-white transition-colors">
                    {t('publicSite.nav.home', 'Home')}
                  </Link>
                </li>
                <li>
                  <Link to="/courses" className="hover:text-white transition-colors">
                    {t('publicSite.nav.courses', 'Courses')}
                  </Link>
                </li>
                <li>
                  <Link to="/pricing" className="hover:text-white transition-colors">
                    {t('publicSite.nav.pricing', 'Tuition & Fees')}
                  </Link>
                </li>
                <li>
                  <Link to="/teachers" className="hover:text-white transition-colors">
                    {t('publicSite.nav.teachers', 'Teachers')}
                  </Link>
                </li>
              </ul>
            </div>

            {/* About & Support */}
            <div className="lg:col-span-2">
              <h4 className="font-bold text-xs uppercase tracking-wider text-white mb-4">
                {t('publicSite.footer.exploreHeading', 'About & Support')}
              </h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li>
                  <Link to="/about" className="hover:text-white transition-colors">
                    {t('publicSite.nav.about', 'About ECC')}
                  </Link>
                </li>
                <li>
                  <Link to="/enrollment" className="hover:text-white transition-colors">
                    {t('publicSite.nav.enrollNow', 'Enroll Now')}
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-white transition-colors">
                    {t('publicSite.nav.contact', 'Contact')}
                  </Link>
                </li>
                <li>
                  <Link to={isLoggedIn ? getDashboardPath() : '/login'} className="hover:text-white transition-colors">
                    {isLoggedIn ? getPortalLabel() : t('publicSite.nav.signIn', 'Sign In')}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Admissions & Inquiries */}
            <div className="lg:col-span-3 space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-white">
                {t('publicSite.footer.admissionsHeading', 'Admissions & Inquiries')}
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                {t('publicSite.footer.admissionsDesc')}
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <Link
                  to="/enrollment"
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  <span>{t('publicSite.footer.submitInquiry', 'Online Enrollment Inquiry')}</span>
                  <ArrowRight size={14} />
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors"
                >
                  <Mail size={14} />
                  <span>{t('publicSite.footer.contactOffice', 'Contact ECC Office')}</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p>
              © {new Date().getFullYear()} {INSTITUTION.englishName}. {t('publicSite.footer.rights', 'All rights reserved.')}
            </p>
            <p className="font-siemreap text-slate-500">
              {INSTITUTION.department}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
