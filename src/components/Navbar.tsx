'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import i18nConfig from '../../i18nConfig';
import styles from './Navbar.module.css';
import { User as UserIcon, LogOut, LayoutDashboard, Menu, X } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchAstrologerWorkspace, resetAstrologerState } from '@/store/slices/astrologerSlice';
import AuthModal from './AuthModal';
import LogoutModal from './LogoutModal';
import { motion, AnimatePresence } from 'framer-motion';

export default function Navbar({ locale }: { locale: string }) {
  const { t, i18n } = useTranslation();
  const currentPathname = usePathname();
  const currentLocale = i18n.language || locale;
  const { data: session } = useSession();
  const dispatch = useAppDispatch();
  const isAstrologer = useAppSelector((state) => state.astrologer.registered);
  const astroInitialized = useAppSelector((state) => state.astrologer.initialized);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [seekerModeOverride, setSeekerModeOverride] = useState(false);

  useEffect(() => {
    if (!session) {
      dispatch(resetAstrologerState());
      return;
    }
    if (!astroInitialized) {
      void dispatch(fetchAstrologerWorkspace());
    }
  }, [session, astroInitialized, dispatch]);

  const inAstrologerDashboard = currentPathname.includes('/astrologer');
  const inAstrologerMode = inAstrologerDashboard || (isAstrologer && !seekerModeOverride);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 16);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isMobileMenuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileMenuOpen]);

  const changeLocale = (newLocale: string) => {
    if (newLocale === currentLocale) return;

    const days = 30;
    const date = new Date();
    date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
    document.cookie = `NEXT_LOCALE=${newLocale};expires=${date.toUTCString()};path=/`;

    const prefixDefault = (i18nConfig as { prefixDefault?: boolean }).prefixDefault;
    const basePath = currentPathname.replace(new RegExp(`^/${locale}(?=/|$)`), '') || '/';
    const newPath =
      newLocale === i18nConfig.defaultLocale && !prefixDefault
        ? basePath
        : `/${newLocale}${basePath === '/' ? '' : basePath}`;
    window.history.replaceState(null, '', newPath);
    document.documentElement.lang = newLocale;
    i18n.changeLanguage(newLocale);
  };

  const changeLocaleSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    changeLocale(e.target.value);
  };

  const navLinks = inAstrologerMode
    ? [{ href: '/astrologer', label: 'Astrologer Workspace', icon: '🌟' }]
    : [
        { href: '/horoscope', label: t('nav_horoscope', 'Horoscope'), icon: '🔮' },
        { href: '/palm-reading', label: t('palm_reading'), icon: '✋' },
        { href: '/birth-chart', label: t('birth_chart'), icon: '🌌' },
        { href: '/marriage-bichar', label: t('marriage_bichar'), icon: '💍' },
        { href: '/consultations', label: t('nav_consult', 'Consult'), icon: '💬' },
      ];

  const closeMobile = () => setIsMobileMenuOpen(false);

  return (
    <>
      <nav className={`${styles.navbar} ${isScrolled ? styles.scrolled : ''}`}>
        <div className={styles.navContainer}>
          <Link href={inAstrologerDashboard ? '/astrologer' : '/'} className={styles.logo} onClick={closeMobile}>
            <div className={styles.logoPlanetContainer}>
              <div className={styles.logoPlanetOrb} />
              <div className={styles.logoPlanetRing} />
            </div>
            <span className={styles.logoText}>
              {inAstrologerDashboard ? 'ZodiacSense Astrologer' : 'ZodiacSense'}
            </span>
          </Link>

          <div className={styles.navLinks}>
            {navLinks.map((link) => (
              <Link key={link.href} href={link.href}>
                <span className={styles.navLinkIcon}>{link.icon}</span>
                <span className={styles.navLinkLabel}>{link.label}</span>
              </Link>
            ))}
            {session && !inAstrologerMode && (
              <>
                <Link href="/dashboard" className={styles.dashboardLink}>
                  <LayoutDashboard size={16} />
                  <span>{t('nav_dashboard')}</span>
                </Link>
                <Link href="/profile" className={styles.dashboardLink} style={{ marginLeft: '1rem' }}>
                  <UserIcon size={16} />
                  <span>{t('nav_profile')}</span>
                </Link>
              </>
            )}
            {session && isAstrologer && (
              <button
                type="button"
                onClick={() => setSeekerModeOverride((p) => !p)}
                className={styles.dashboardLink}
                style={{ cursor: 'pointer', fontSize: '0.82rem' }}
              >
                <span>{inAstrologerMode ? 'Switch to Seeker View' : 'Astrologer Mode'}</span>
              </button>
            )}
          </div>

          <div className={styles.actions}>
            <select
              suppressHydrationWarning
              value={currentLocale}
              onChange={changeLocaleSelect}
              className={styles.langSelect}
              aria-label="Select Language"
            >
              <option value="en">EN</option>
              <option value="hi">हिं</option>
              <option value="bn">বাং</option>
            </select>

            {session ? (
              <div className={styles.userMenu}>
                <span className={styles.userName}>
                  <UserIcon size={16} />
                  <span className={styles.userNameText}>{session.user?.name?.split(' ')[0] || 'User'}</span>
                </span>
                <button
                  suppressHydrationWarning
                  onClick={() => setIsLogoutModalOpen(true)}
                  className={styles.signOutBtn}
                  title={t('nav_signout')}
                  aria-label="Sign Out"
                >
                  <LogOut size={15} />
                  <span className={styles.signOutText}>{t('nav_logout')}</span>
                </button>
              </div>
            ) : (
              <button suppressHydrationWarning onClick={() => setIsAuthOpen(true)} className={styles.signInBtn}>
                {t('nav_signin')}
              </button>
            )}

            <button
              className={styles.hamburger}
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </nav>

      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            className={styles.mobileMenu}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <div className={styles.mobileMenuInner}>
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
                <div className={styles.mobileLangRow} role="radiogroup" aria-label="Select Language">
                  <span className={styles.mobileLangLabel}>🌐 {t('select_language')}</span>
                  <div className={styles.mobileLangBtns}>
                    {[
                      { code: 'en', label: 'English' },
                      { code: 'hi', label: 'हिन्दी' },
                      { code: 'bn', label: 'বাংলা' },
                    ].map((lang) => (
                      <button
                        key={lang.code}
                        suppressHydrationWarning
                        role="radio"
                        aria-checked={currentLocale === lang.code}
                        className={`${styles.mobileLangBtn} ${currentLocale === lang.code ? styles.mobileLangBtnActive : ''}`}
                        onClick={() => {
                          if (currentLocale !== lang.code) changeLocale(lang.code);
                        }}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>

              {navLinks.map((link, i) => (
                <motion.div
                  key={link.href}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.07 }}
                >
                  <Link href={link.href} className={styles.mobileNavLink} onClick={closeMobile}>
                    <span className={styles.mobileNavIcon}>{link.icon}</span>
                    <span>{link.label}</span>
                  </Link>
                </motion.div>
              ))}
              {session && !inAstrologerMode && (
                <>
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: navLinks.length * 0.07 }}
                  >
                    <Link href="/dashboard" className={styles.mobileNavLink} onClick={closeMobile}>
                      <LayoutDashboard size={18} />
                      <span>{t('nav_dashboard')}</span>
                    </Link>
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: navLinks.length * 0.07 + 0.05 }}
                  >
                    <Link href="/profile" className={styles.mobileNavLink} onClick={closeMobile}>
                      <UserIcon size={18} />
                      <span>{t('nav_my_profile')}</span>
                    </Link>
                  </motion.div>
                </>
              )}
              {session && (
                <>
                  {isAstrologer && (
                    <button
                      type="button"
                      onClick={() => {
                        setSeekerModeOverride((p) => !p);
                        closeMobile();
                      }}
                      className={styles.mobileNavLink}
                      style={{ width: '100%', cursor: 'pointer' }}
                    >
                      <span>{inAstrologerMode ? '🔄 Switch to Seeker View' : '🌟 Switch to Astrologer Mode'}</span>
                    </button>
                  )}
                  <motion.button
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: (navLinks.length + 1) * 0.07 }}
                    onClick={() => {
                      closeMobile();
                      setIsLogoutModalOpen(true);
                    }}
                    className={styles.mobileNavLink}
                    style={{ color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)', width: '100%', cursor: 'pointer' }}
                  >
                    <LogOut size={18} />
                    <span>{t('nav_signout')}</span>
                  </motion.button>
                </>
              )}

              {!session && (
                <motion.button
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: (navLinks.length + 1) * 0.07 }}
                  onClick={() => {
                    closeMobile();
                    setIsAuthOpen(true);
                  }}
                  className={`${styles.signInBtn} ${styles.mobileSignIn}`}
                >
                  {t('nav_signin')}
                </motion.button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />

      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={() => {
          setIsLogoutModalOpen(false);
          signOut({ callbackUrl: '/' });
        }}
      />
    </>
  );
}
