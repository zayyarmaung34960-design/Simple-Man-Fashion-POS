import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { getTodayStr } from './formatters.js';

/**
 * Exports an array of objects (or multiple sheets) to an Excel (.xlsx) file.
 */
export function exportToExcel(sheets, filenamePrefix = 'SimpleManFashion_Report') {
  const wb = XLSX.utils.book_new();
  const sheetList = Array.isArray(sheets) ? sheets : [{ name: 'Report', rows: sheets }];

  for (const sheet of sheetList) {
    const safeRows = sheet.rows && sheet.rows.length > 0 ? sheet.rows : [{ Message: 'No Data' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    const colWidths = Object.keys(safeRows[0]).map((key) => ({
      wch: Math.max(key.length + 4, 14),
    }));
    ws['!cols'] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws, String(sheet.name || 'Sheet1').slice(0, 31));
  }

  XLSX.writeFile(wb, `${filenamePrefix}_${getTodayStr()}.xlsx`);
}

/**
 * Captures an HTML element (supporting Myanmar Unicode perfectly) and downloads as A4 PDF.
 */
export async function exportElementToPDF(element, filenamePrefix = 'SimpleManFashion_Report') {
  if (!element) throw new Error('Export element not found');
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
  });
  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgProps = pdf.getImageProperties(imgData);
  const imgHeight = (imgProps.height * pageWidth) / imgProps.width;

  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(imgData, 'PNG', 0, position, pageWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, 'PNG', 0, position, pageWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  pdf.save(`${filenamePrefix}_${getTodayStr()}.pdf`);
}

/**
 * Downloads any JSON object as a backup file.
 */
export function downloadJsonBackup(data, shopCode = 'SHOP') {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_${shopCode}_${getTodayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
