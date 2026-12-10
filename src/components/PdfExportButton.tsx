'use client';

import React, { useState } from 'react';
import { FileDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { jsPDF } from 'jspdf';

interface PdfExportButtonProps {
  title: string;
  filename: string;
  content: string;
  subtitle?: string;
}

export default function PdfExportButton({ title, filename, content, subtitle }: PdfExportButtonProps) {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);

  const handleExport = () => {
    if (exporting) return;
    setExporting(true);
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 42;
      const maxWidth = pageWidth - margin * 2;
      let y = 52;

      doc.setFontSize(17);
      doc.text(title, margin, y);
      y += 20;

      if (subtitle) {
        doc.setFontSize(10);
        doc.setTextColor(100);
        doc.text(subtitle, margin, y);
        y += 18;
      }

      doc.setDrawColor(180);
      doc.line(margin, y, pageWidth - margin, y);
      y += 18;

      doc.setTextColor(25);
      doc.setFontSize(10.5);

      const cleanLines = content
        .replace(/[#*_`]/g, '')
        .split('\n');

      for (const rawLine of cleanLines) {
        const line = rawLine.trim();
        if (!line) {
          y += 8;
          continue;
        }
        const wrapped = doc.splitTextToSize(line, maxWidth) as string[];
        for (const w of wrapped) {
          if (y > pageHeight - margin) {
            doc.addPage();
            y = margin;
          }
          doc.text(w, margin, y);
          y += 14;
        }
      }

      doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={exporting}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.45rem',
        padding: '0.5rem 1rem',
        borderRadius: '999px',
        background: 'rgba(139, 92, 246, 0.16)',
        border: '1px solid rgba(139, 92, 246, 0.45)',
        color: '#e9d5ff',
        fontWeight: 600,
        fontSize: '0.86rem',
        cursor: exporting ? 'not-allowed' : 'pointer',
      }}
    >
      <FileDown size={16} />
      <span>{exporting ? t('pdf_exporting', 'Creating PDF...') : t('pdf_download', 'Download PDF')}</span>
    </button>
  );
}
