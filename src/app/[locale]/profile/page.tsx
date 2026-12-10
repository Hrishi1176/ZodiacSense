'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from 'react-i18next';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useToast } from '@/context/ToastContext';
import styles from './page.module.css';
import Loader from '@/components/Loader';
import type { LocationPick } from '@/components/LocationPicker';

const LocationPicker = dynamic(() => import('@/components/LocationPicker'), { ssr: false });

export default function ProfilePage() {
  const { status } = useSession();
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();
  
  const [formData, setFormData] = useState({ name: '', date: '', time: '', timeUnknown: false, location: '' });
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/');
    } else if (status === 'authenticated') {
      fetch('/api/user/profile')
        .then(res => res.json())
        .then(data => {
          if (data.birthDetails) {
            setFormData({
              name: data.birthDetails.name ?? '',
              date: data.birthDetails.date ?? '',
              time: data.birthDetails.time ?? '',
              timeUnknown: Boolean(data.birthDetails.timeUnknown),
              location: data.birthDetails.location ?? '',
            });
            if (typeof data.birthDetails.lat === 'number' && typeof data.birthDetails.lng === 'number') {
              setPicked({ lat: data.birthDetails.lat, lng: data.birthDetails.lng });
            }
          }
          setLoading(false);
        })
        .catch(() => {
          setLoading(false);
        });
    }
  }, [status, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.location.trim()) {
      showToast(t('profile_pob_required'), 'warning', t('profile_pob_required_title'));
      return;
    }
    setSaving(true);
    
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          time: formData.timeUnknown ? '12:00' : formData.time,
          timeUnknown: formData.timeUnknown,
          lat: picked?.lat,
          lng: picked?.lng,
        })
      });
      
      if (!res.ok) throw new Error('Failed to save profile');
      
      showToast(t('profile_toast_saved'), 'success', t('profile_toast_saved_title'));
    } catch {
      showToast(t('profile_toast_error'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || status === 'loading') {
    return <Loader text={t('profile_loading')} />;
  }

  return (
    <div className={styles.container}>
      <motion.h1 
        className={styles.title}
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {t('profile_title')}
      </motion.h1>
      <motion.p 
        className={styles.subtitle}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
      >
        {t('profile_subtitle')}
      </motion.p>

      <motion.div 
        className={styles.card}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2 }}
      >
        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label>{t('profile_full_name')}</label>
            <input 
              type="text" 
              required 
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder={t('profile_name_ph')}
            />
          </div>
          <div className={styles.formGroup}>
            <label>{t('profile_dob')}</label>
            <input 
              type="date" 
              required 
              value={formData.date}
              onChange={e => setFormData({ ...formData, date: e.target.value })}
            />
          </div>
          <div className={styles.formGroup}>
            <label>{t('profile_tob')}</label>
            <input 
              type="time" 
              required={!formData.timeUnknown}
              disabled={formData.timeUnknown}
              value={formData.timeUnknown ? '12:00' : formData.time}
              onChange={e => setFormData({ ...formData, time: e.target.value })}
            />
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.5rem',
                fontSize: '0.85rem',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={formData.timeUnknown}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    timeUnknown: e.target.checked,
                    time: e.target.checked ? '12:00' : formData.time,
                  })
                }
                style={{ width: 'auto' }}
              />
              {t('time_unknown_label', 'Exact birth time unknown (use noon estimate)')}
            </label>
          </div>
          <div className={styles.formGroup} style={{ textAlign: 'left' }}>
            <label>{t('profile_pob')}</label>
            <LocationPicker
              placeholder={t('lp_search_placeholder')}
              locateLabel={t('lp_use_my_location')}
              initial={picked}
              initialName={formData.location || undefined}
              onPick={(p: LocationPick) => {
                setFormData((prev) => ({ ...prev, location: p.displayName }));
                setPicked({ lat: p.lat, lng: p.lng });
              }}
            />
          </div>

          <button type="submit" className={styles.button} disabled={saving}>
            {saving ? t('profile_saving') : t('profile_save')}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
