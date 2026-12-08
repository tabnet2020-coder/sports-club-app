/* global ExcelJS, XLSX */
import { normalizeDigits } from './core.js';

let _cachedDefaultLogoBase64 = null;

/**
 * Generates or loads a PNG Data URL of the Club Logo so every Excel sheet
 * embeds the real club logo image reliably (works offline & online).
 */
export async function getClubLogoDataUrl(customLogoDataUrl) {
  if (customLogoDataUrl && customLogoDataUrl.startsWith('data:image/')) {
    return customLogoDataUrl;
  }
  if (customLogoDataUrl && customLogoDataUrl.startsWith('http')) {
    try {
      const resp = await fetch(customLogoDataUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
        if (dataUrl) return dataUrl;
      }
    } catch (_) {}
  }
  if (_cachedDefaultLogoBase64) return _cachedDefaultLogoBase64;

  // Try loading /icons/icon-192.png first
  try {
    const resp = await fetch('/icons/icon-192.png');
    if (resp.ok) {
      const blob = await resp.blob();
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      if (dataUrl) {
        _cachedDefaultLogoBase64 = dataUrl;
        return dataUrl;
      }
    }
  } catch (_) {}

  // Fallback: Draw crisp high-res Club Logo on an offscreen 192x192 canvas
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.roundRect(0, 0, 192, 192, 38);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(96, 96, 64, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#5eead4';
  ctx.fillRect(54, 88, 84, 14);
  ctx.fillRect(42, 68, 14, 54);
  ctx.fillRect(30, 77, 10, 36);
  ctx.fillRect(136, 68, 14, 54);
  ctx.fillRect(152, 77, 10, 36);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(64, 134);
  ctx.lineTo(80, 134);
  ctx.lineTo(88, 120);
  ctx.lineTo(96, 144);
  ctx.lineTo(105, 128);
  ctx.lineTo(112, 134);
  ctx.lineTo(128, 134);
  ctx.stroke();

  _cachedDefaultLogoBase64 = canvas.toDataURL('image/png');
  return _cachedDefaultLogoBase64;
}

function applyA4PageSetup(ws, orientation = 'landscape', titleRows = '1:6') {
  ws.views = [{ rightToLeft: true }];
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.35,
      bottom: 0.35,
      header: 0.15,
      footer: 0.15
    },
    printTitlesRow: titleRows
  };
}

function addBrandedSheetHeader(wb, ws, logoDataUrl, club, reportTitle, totalCols, subtitleExtra = '') {
  const nowStr = new Date().toLocaleString('ar-LY', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const lastCol = Math.max(4, totalCols);

  // Rows 1..4 reserved for Club Logo + Branded Banner
  ws.getRow(1).height = 26;
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 20;
  ws.getRow(4).height = 10;

  // Logo cell area (Column A, Rows 1..3)
  ws.mergeCells(1, 1, 3, 1);
  const logoCell = ws.getCell(1, 1);
  logoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  logoCell.alignment = { vertical: 'middle', horizontal: 'center' };

  if (logoDataUrl) {
    try {
      const imgId = wb.addImage({
        base64: logoDataUrl,
        extension: 'png'
      });
      ws.addImage(imgId, {
        tl: { col: 0.12, row: 0.12 },
        ext: { width: 58, height: 58 }
      });
    } catch (_) {}
  }

  // Row 1 (Col 2..lastCol): Club Name
  ws.mergeCells(1, 2, 1, lastCol);
  const c1 = ws.getCell(1, 2);
  c1.value = `${club.name || 'نادي اللياقة الذكي'}  —  ${reportTitle}`;
  c1.font = { name: 'Cairo', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  c1.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };

  // Row 2 (Col 2..lastCol): Date & Time + Club Address & Phone
  ws.mergeCells(2, 2, 2, lastCol);
  const c2 = ws.getCell(2, 2);
  c2.value = `📅 التاريخ والوقت: ${nowStr}   |   📍 العنوان: ${club.address || 'سبها، ليبيا'}   |   📞 الهاتف: 0923482662`;
  c2.font = { name: 'Cairo', size: 10, bold: true, color: { argb: 'FFCCFBF1' } };
  c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF115E59' } };
  c2.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };

  // Row 3 (Col 2..lastCol): Subtitle / A4 Print Ready Indicator
  ws.mergeCells(3, 2, 3, lastCol);
  const c3 = ws.getCell(3, 2);
  c3.value = subtitleExtra || 'تقرير رسمي منسق ومجهز للطباعة على ورق A4';
  c3.font = { name: 'Cairo', size: 9.5, italic: false, color: { argb: 'FF0F172A' } };
  c3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDFA' } };
  c3.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };

  for (let r = 1; r <= 3; r++) {
    for (let col = 1; col <= lastCol; col++) {
      ws.getCell(r, col).border = {
        top: { style: 'thin', color: { argb: 'FF99F6E4' } },
        bottom: { style: 'thin', color: { argb: 'FF99F6E4' } },
        left: { style: 'thin', color: { argb: 'FF99F6E4' } },
        right: { style: 'thin', color: { argb: 'FF99F6E4' } }
      };
    }
  }
}

function styleDataCell(cell, { bold = false, align = 'right', bg = null, color = 'FF1E293B', numFmt = null } = {}) {
  cell.font = { name: 'Cairo', size: 10, bold, color: { argb: color } };
  cell.alignment = { vertical: 'middle', horizontal: align, wrapText: true };
  if (bg) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  }
  if (numFmt) {
    cell.numFmt = numFmt;
  }
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
  };
}

// ==================== 1. MEMBERS A4 EXCEL EXPORT ====================
export async function exportMembersExcelA4(club, members) {
  if (typeof ExcelJS === 'undefined') return false;
  const wb = new ExcelJS.Workbook();
  wb.creator = club.name || 'نادي اللياقة الذكي';
  wb.created = new Date();

  const logoDataUrl = await getClubLogoDataUrl(club.logoDataUrl);
  const ws = wb.addWorksheet('سجل_المشتركين_A4');

  const columnsDef = [
    { header: '#', width: 6, group: 'basic' },
    { header: 'اسم المشترك', width: 24, group: 'basic' },
    { header: 'رقم العضوية (الباركود)', width: 20, group: 'basic' },
    { header: 'العمر', width: 8, group: 'basic' },
    { header: 'رقم الهاتف', width: 15, group: 'basic' },
    { header: 'الوزن (كجم)', width: 11, group: 'basic' },
    { header: 'الطول (سم)', width: 11, group: 'basic' },
    { header: 'مؤشر كتلة الجسم (BMI)', width: 18, group: 'basic' },

    { header: 'أمراض مزمنة', width: 12, group: 'health' },
    { header: 'تفاصيل الأمراض', width: 20, group: 'health' },
    { header: 'إصابات سابقة', width: 12, group: 'health' },
    { header: 'مكان الإصابة', width: 18, group: 'health' },

    { header: 'الذراع اليمنى', width: 12, group: 'meas' },
    { header: 'الذراع اليسرى', width: 12, group: 'meas' },
    { header: 'الفخذ الأيمن', width: 12, group: 'meas' },
    { header: 'الفخذ الأيسر', width: 12, group: 'meas' },
    { header: 'المؤخرة', width: 11, group: 'meas' },
    { header: 'الخصر', width: 11, group: 'meas' },
    { header: 'البطن العلوية', width: 13, group: 'meas' },
    { header: 'البطن السفلية', width: 13, group: 'meas' },
    { header: 'الصدر', width: 11, group: 'meas' },
    { header: 'الأكتاف', width: 11, group: 'meas' },
    { header: 'السمانة اليمنى', width: 13, group: 'meas' },
    { header: 'السمانة اليسرى', width: 13, group: 'meas' },

    { header: 'فترة التمارين', width: 13, group: 'sub' },
    { header: 'المدرب / المدربة', width: 18, group: 'sub' },
    { header: 'قيمة الاشتراك (د.ل)', width: 16, group: 'sub' },
    { header: 'المدفوع (د.ل)', width: 15, group: 'sub' },
    { header: 'المتبقي (د.ل)', width: 15, group: 'sub' },
    { header: 'طريقة الدفع', width: 15, group: 'sub' },
    { header: 'تاريخ الدفع', width: 14, group: 'sub' },
    { header: 'ملاحظات', width: 22, group: 'sub' }
  ];

  const totalCols = columnsDef.length;
  applyA4PageSetup(ws, 'landscape', '1:6');
  addBrandedSheetHeader(
    wb,
    ws,
    logoDataUrl,
    club,
    'سجل المشتركين الشامل وقياسات الجسم',
    totalCols,
    `إجمالي المشتركين المسجلين: ${members.length} مشترك   |   اسم المشترك وجميع بياناته مرتبة أفقياً للطباعة على ورق A4`
  );

  columnsDef.forEach((col, i) => {
    ws.getColumn(i + 1).width = col.width;
  });

  // Row 5: Category Super-Headers (وضح كل قسم في الأعلى)
  const groupSpans = [
    { start: 1, end: 8, title: '1️⃣ البيانات الأساسية للمشترك', bg: 'FF0F766E' },
    { start: 9, end: 12, title: '2️⃣ الحالة الصحية والإصابات', bg: 'FF0369A1' },
    { start: 13, end: 24, title: '3️⃣ قياسات أجزاء الجسم (سم)', bg: 'FF4338CA' },
    { start: 25, end: 32, title: '4️⃣ التدريب والاشتراك المالي', bg: 'FFB45309' }
  ];
  ws.getRow(5).height = 24;
  groupSpans.forEach((g) => {
    ws.mergeCells(5, g.start, 5, g.end);
    const cell = ws.getCell(5, g.start);
    cell.value = g.title;
    styleDataCell(cell, { bold: true, align: 'center', bg: g.bg, color: 'FFFFFFFF' });
  });

  // Row 6: Column Headers
  const headerRow = ws.getRow(6);
  headerRow.height = 26;
  const groupSubBg = {
    basic: 'FF115E59',
    health: 'FF075985',
    meas: 'FF3730A3',
    sub: 'FF92400E'
  };
  columnsDef.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    styleDataCell(cell, { bold: true, align: 'center', bg: groupSubBg[col.group], color: 'FFFFFFFF' });
  });

  // Rows 7+: Members side-by-side
  members.forEach((m, index) => {
    const rowIdx = 7 + index;
    const row = ws.getRow(rowIdx);
    row.height = 22;
    const ms = m.measurements || {};
    const zebraBg = index % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';

    const values = [
      index + 1,
      m.name || '',
      m.id || '',
      Number(m.age) || m.age || '',
      m.phone || '',
      Number(m.weight) || m.weight || '',
      Number(m.height) || m.height || '',
      m.bmi || '',

      m.hasDisease || 'لا',
      (m.diseases || []).join('، ') || '—',
      m.hasInjury || 'لا',
      m.injuryLocation || '—',

      ms.armRight || '-',
      ms.armLeft || '-',
      ms.thighRight || '-',
      ms.thighLeft || '-',
      ms.glutes || '-',
      ms.waist || '-',
      ms.upperAbdomen || '-',
      ms.lowerAbdomen || '-',
      ms.chest || '-',
      ms.shoulders || '-',
      ms.calfRight || '-',
      ms.calfLeft || '-',

      m.shift || '',
      m.coach || '',
      Number(m.totalFee) || 0,
      Number(m.paidAmount) || 0,
      Number(m.remaining) || 0,
      m.paymentMethod || '',
      m.payDate || '',
      m.notes || ''
    ];

    values.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      const isName = cIdx === 1;
      const isMoney = cIdx === 26 || cIdx === 27 || cIdx === 28;
      const isRemaining = cIdx === 28;
      let cellBg = zebraBg;
      let cellColor = 'FF1E293B';
      if (isName) cellBg = 'FFF0FDFA';
      if (isRemaining) {
        if (Number(val) > 0) {
          cellBg = 'FFFEF3C7';
          cellColor = 'FF92400E';
        } else {
          cellBg = 'FFD1FAE5';
          cellColor = 'FF065F46';
        }
      }
      styleDataCell(cell, {
        bold: isName || isRemaining || cIdx === 0,
        align: isName || cIdx === 9 || cIdx === 11 || cIdx === 31 ? 'right' : 'center',
        bg: cellBg,
        color: cellColor,
        numFmt: isMoney ? '#,##0.00' : null
      });
    });
  });

  // Grand Totals Row
  const totalRowIdx = 7 + members.length;
  const totalRow = ws.getRow(totalRowIdx);
  totalRow.height = 25;
  ws.mergeCells(totalRowIdx, 1, totalRowIdx, 26);
  const lblCell = totalRow.getCell(1);
  lblCell.value = `الإجمالي الكلي (${members.length} مشترك)`;
  styleDataCell(lblCell, { bold: true, align: 'center', bg: 'FFCCFBF1', color: 'FF115E59' });

  const sumTotalFee = members.reduce((s, m) => s + (Number(m.totalFee) || 0), 0);
  const sumPaid = members.reduce((s, m) => s + (Number(m.paidAmount) || 0), 0);
  const sumRem = members.reduce((s, m) => s + (Number(m.remaining) || 0), 0);

  [
    { col: 27, val: sumTotalFee, bg: 'FFCCFBF1', color: 'FF115E59' },
    { col: 28, val: sumPaid, bg: 'FFD1FAE5', color: 'FF065F46' },
    { col: 29, val: sumRem, bg: 'FFFEF3C7', color: 'FF92400E' }
  ].forEach((item) => {
    const c = totalRow.getCell(item.col);
    c.value = item.val;
    styleDataCell(c, { bold: true, align: 'center', bg: item.bg, color: item.color, numFmt: '#,##0.00' });
  });
  for (let c = 30; c <= 32; c++) {
    styleDataCell(totalRow.getCell(c), { bold: true, align: 'center', bg: 'FFCCFBF1' });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const safeName = (club.name || 'club').replace(/[^\w\u0600-\u06FF-]+/g, '_');
  const fileName = `سجل_المشتركين_A4_${safeName}_${new Date().toISOString().split('T')[0]}.xlsx`;
  triggerBlobDownload(
    buffer,
    fileName,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  return true;
}

// ==================== 2. FINANCIAL A4 EXCEL EXPORT (GROUPED BY CLASSIFICATION + TOP ITEM HEADERS) ====================
export async function exportFinanceExcelA4(club, members, financeTx, commissionsList, shareMode = false) {
  if (typeof ExcelJS === 'undefined') return null;
  const wb = new ExcelJS.Workbook();
  wb.creator = club.name || 'نادي اللياقة الذكي';
  wb.created = new Date();

  const logoDataUrl = await getClubLogoDataUrl(club.logoDataUrl);

  const subRevenue = members.reduce((s, m) => s + (Number(m.paidAmount) || 0), 0);
  const salesList = financeTx.filter((tx) => tx.type === 'مبيعات');
  const purchasesList = financeTx.filter((tx) => tx.type === 'مشتريات');
  const expensesList = financeTx.filter((tx) => tx.type === 'مصروفات');
  const commPayoutList = financeTx.filter((tx) => tx.type === 'صرف نسبة مدرب');

  const salesTotal = salesList.reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
  const purchasesTotal = purchasesList.reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
  const expensesTotal = expensesList.reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
  const commPaidTotal = commPayoutList.reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);

  const totalRevenue = subRevenue + salesTotal;
  const totalOutflow = purchasesTotal + expensesTotal + commPaidTotal;
  const netProfit = totalRevenue - totalOutflow;

  // ---------- SHEET 1: الملخص المالي والتصنيفات (Top Item & Classification Overview) ----------
  const ws1 = wb.addWorksheet('الملخص_المالي_والتصنيفات');
  applyA4PageSetup(ws1, 'landscape', '1:6');
  addBrandedSheetHeader(
    wb,
    ws1,
    logoDataUrl,
    club,
    'التقرير المالي الشامل — ملخص البنود والتصنيفات',
    6,
    'توضيح تفصيلي لكل بند وتصنيف مالي مع صافي الربح الفعلي للنادي (جاهز لورق A4)'
  );

  [14, 34, 20, 16, 20, 22].forEach((w, i) => {
    ws1.getColumn(i + 1).width = w;
  });

  // Top Explanatory Banner explaining what each item/category represents
  ws1.getRow(5).height = 24;
  ws1.mergeCells(5, 1, 5, 6);
  const s1Banner = ws1.getCell(5, 1);
  s1Banner.value = '📌 جدول توضيح البنود المالية مصنفة حسب النوع والتصنيف';
  styleDataCell(s1Banner, { bold: true, align: 'right', bg: 'FF0F766E', color: 'FFFFFFFF' });

  const s1Headers = ['رمز البند', 'ما هو البند / التصنيف', 'نوع البند', 'عدد العمليات', 'الإجمالي (د.ل)', 'ملاحظات التصنيف'];
  const r6 = ws1.getRow(6);
  r6.height = 25;
  s1Headers.forEach((h, i) => {
    const c = r6.getCell(i + 1);
    c.value = h;
    styleDataCell(c, { bold: true, align: 'center', bg: 'FF115E59', color: 'FFFFFFFF' });
  });

  const itemSummaryRows = [
    {
      code: 'ITEM-01',
      name: 'بند إيرادات اشتراكات المشتركين',
      kind: 'إيرادات (+)',
      count: members.length,
      total: subRevenue,
      note: 'المبالغ المحصّلة من اشتراكات الأعضاء المسجلين',
      bg: 'FFD1FAE5',
      color: 'FF065F46'
    },
    {
      code: 'ITEM-02',
      name: 'بند مبيعات النادي (مكملات، مشروبات، ملابس...)',
      kind: 'إيرادات (+)',
      count: salesList.length,
      total: salesTotal,
      note: 'إيرادات المبيعات الإضافية داخل النادي',
      bg: 'FFD1FAE5',
      color: 'FF065F46'
    },
    {
      code: 'ITEM-03',
      name: 'بند مشتريات النادي (أجهزة، معدات، بضائع...)',
      kind: 'مشتريات (-)',
      count: purchasesList.length,
      total: purchasesTotal,
      note: 'تكلفة شراء الأجهزة والمستلزمات والبضائع',
      bg: 'FFDBEAFE',
      color: 'FF1E40AF'
    },
    {
      code: 'ITEM-04',
      name: 'بند المصروفات التشغيلية (إيجار، كهرباء، صيانة...)',
      kind: 'مصروفات (-)',
      count: expensesList.length,
      total: expensesTotal,
      note: 'المصاريف الإدارية والتشغيلية اليومية والشهرية',
      bg: 'FFFEE2E2',
      color: 'FF991B1B'
    },
    {
      code: 'ITEM-05',
      name: 'بند نسب وعمولات المدربين المصروفة',
      kind: 'نسب مدربين (-)',
      count: commPayoutList.length,
      total: commPaidTotal,
      note: 'المبالغ المصروفة للمدربين من نسب الاشتراكات',
      bg: 'FFFEF3C7',
      color: 'FF92400E'
    }
  ];

  itemSummaryRows.forEach((item, idx) => {
    const r = ws1.getRow(7 + idx);
    r.height = 23;
    const vals = [item.code, item.name, item.kind, item.count, item.total, item.note];
    vals.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      styleDataCell(cell, {
        bold: cIdx === 0 || cIdx === 1 || cIdx === 4,
        align: cIdx === 1 || cIdx === 5 ? 'right' : 'center',
        bg: cIdx === 2 || cIdx === 4 ? item.bg : idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF',
        color: cIdx === 2 || cIdx === 4 ? item.color : 'FF1E293B',
        numFmt: cIdx === 4 ? '#,##0.00' : null
      });
    });
  });

  // Final Net Summary Block on Sheet 1
  const netStartRow = 13;
  const kpis = [
    { label: 'إجمالي الإيرادات الكلية للنادي (اشتراكات + مبيعات)', val: totalRevenue, bg: 'FFD1FAE5', color: 'FF065F46' },
    { label: 'إجمالي المشتريات والمصروفات ونسب المدربين', val: totalOutflow, bg: 'FFFEE2E2', color: 'FF991B1B' },
    {
      label: 'صافي الربح الفعلي للنادي (د.ل)',
      val: netProfit,
      bg: netProfit >= 0 ? 'FFCCFBF1' : 'FFFEE2E2',
      color: netProfit >= 0 ? 'FF0F766E' : 'FF991B1B'
    }
  ];
  kpis.forEach((k, idx) => {
    const rIdx = netStartRow + idx;
    const r = ws1.getRow(rIdx);
    r.height = 26;
    ws1.mergeCells(rIdx, 1, rIdx, 4);
    const cLabel = r.getCell(1);
    cLabel.value = k.label;
    styleDataCell(cLabel, { bold: true, align: 'right', bg: k.bg, color: k.color });

    ws1.mergeCells(rIdx, 5, rIdx, 6);
    const cVal = r.getCell(5);
    cVal.value = k.val;
    styleDataCell(cVal, { bold: true, align: 'center', bg: k.bg, color: k.color, numFmt: '#,##0.00' });
  });

  // ---------- SHEET 2: الحركات المالية منسقة حسب التصنيف (With Top Banner Explaining Each Category) ----------
  const ws2 = wb.addWorksheet('الحركات_حسب_التصنيف');
  applyA4PageSetup(ws2, 'landscape', '1:4');
  addBrandedSheetHeader(
    wb,
    ws2,
    logoDataUrl,
    club,
    'سجل الحركات المالية منسقاً ومرتباً حسب التصنيف والبند',
    9,
    'كل قسم يبدأ بخانة علوية توضح ما هو البند والتصنيف، متبوعاً بالتفاصيل والإجمالي الفرعي'
  );

  [6, 14, 18, 28, 20, 11, 14, 16, 24].forEach((w, i) => {
    ws2.getColumn(i + 1).width = w;
  });

  const sections = [
    {
      title: '🟢 البند الأول: المبيعات (إيرادات بيع المكملات والمشروبات والمستلزمات)',
      bg: 'FF065F46',
      subBg: 'FFD1FAE5',
      textColor: 'FF065F46',
      rows: salesList
    },
    {
      title: '🔵 البند الثاني: المشتريات (شراء الأجهزة والمعدات والبضائع)',
      bg: 'FF1E40AF',
      subBg: 'FFDBEAFE',
      textColor: 'FF1E40AF',
      rows: purchasesList
    },
    {
      title: '🔴 البند الثالث: المصروفات التشغيلية (الإيجار، الكهرباء، الصيانة، الفواتير)',
      bg: 'FF991B1B',
      subBg: 'FFFEE2E2',
      textColor: 'FF991B1B',
      rows: expensesList
    },
    {
      title: '🟡 البند الرابع: صرف نسب وعمولات المدربين',
      bg: 'FF92400E',
      subBg: 'FFFEF3C7',
      textColor: 'FF92400E',
      rows: commPayoutList
    }
  ];

  let curRow = 5;
  sections.forEach((sec) => {
    // Top Banner Row explaining what this classification item is
    ws2.getRow(curRow).height = 24;
    ws2.mergeCells(curRow, 1, curRow, 9);
    const secBanner = ws2.getCell(curRow, 1);
    secBanner.value = sec.title;
    styleDataCell(secBanner, { bold: true, align: 'right', bg: sec.bg, color: 'FFFFFFFF' });
    curRow++;

    // Column Header Row for this section
    const hRow = ws2.getRow(curRow);
    hRow.height = 23;
    ['#', 'التاريخ', 'التصنيف', 'البيان / اسم البند', 'طريقة الدفع', 'الكمية', 'سعر الوحدة', 'الإجمالي (د.ل)', 'ملاحظات'].forEach(
      (h, idx) => {
        const cell = hRow.getCell(idx + 1);
        cell.value = h;
        styleDataCell(cell, { bold: true, align: 'center', bg: sec.subBg, color: sec.textColor });
      }
    );
    curRow++;

    if (!sec.rows.length) {
      ws2.getRow(curRow).height = 21;
      ws2.mergeCells(curRow, 1, curRow, 9);
      const emptyCell = ws2.getCell(curRow, 1);
      emptyCell.value = 'لا توجد حركات مسجلة في هذا البند حتى الآن.';
      styleDataCell(emptyCell, { bold: false, align: 'center', bg: 'FFF8FAFC', color: 'FF64748B' });
      curRow += 2;
      return;
    }

    sec.rows.forEach((tx, idx) => {
      const r = ws2.getRow(curRow);
      r.height = 21;
      const vals = [
        idx + 1,
        tx.date || '',
        tx.category || 'أخرى',
        tx.title || '',
        tx.paymentMethod || 'نقدي',
        Number(tx.quantity) || 1,
        Number(tx.unitPrice) || 0,
        Number(tx.totalAmount) || 0,
        tx.notes || '—'
      ];
      vals.forEach((v, cIdx) => {
        const cell = r.getCell(cIdx + 1);
        cell.value = v;
        styleDataCell(cell, {
          bold: cIdx === 3 || cIdx === 7,
          align: cIdx === 3 || cIdx === 8 ? 'right' : 'center',
          bg: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF',
          numFmt: cIdx === 6 || cIdx === 7 ? '#,##0.00' : null
        });
      });
      curRow++;
    });

    // Subtotal row for this classification
    const subSum = sec.rows.reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
    const subRow = ws2.getRow(curRow);
    subRow.height = 23;
    ws2.mergeCells(curRow, 1, curRow, 7);
    const subLbl = subRow.getCell(1);
    subLbl.value = `إجمالي ${sec.title.replace(/^[^\s]+\s/, '')} (${sec.rows.length} حركة)`;
    styleDataCell(subLbl, { bold: true, align: 'right', bg: sec.subBg, color: sec.textColor });

    const subVal = subRow.getCell(8);
    subVal.value = subSum;
    styleDataCell(subVal, { bold: true, align: 'center', bg: sec.subBg, color: sec.textColor, numFmt: '#,##0.00' });
    styleDataCell(subRow.getCell(9), { bold: true, align: 'center', bg: sec.subBg });
    curRow += 2;
  });

  // ---------- SHEET 3: نسب ومستحقات المدربين ----------
  const ws3 = wb.addWorksheet('نسب_ومستحقات_المدربين');
  applyA4PageSetup(ws3, 'landscape', '1:6');
  addBrandedSheetHeader(
    wb,
    ws3,
    logoDataUrl,
    club,
    'كشف نسب ومستحقات المدربين من الاشتراكات المحصّلة',
    8,
    'البند: احتساب النسبة المئوية لكل مدرب/مدربة بناءً على الاشتراكات المدفوعة لمتدربيه'
  );

  [6, 26, 15, 22, 16, 20, 18, 18].forEach((w, i) => {
    ws3.getColumn(i + 1).width = w;
  });

  ws3.getRow(5).height = 24;
  ws3.mergeCells(5, 1, 5, 8);
  const cTop = ws3.getCell(5, 1);
  cTop.value = '🏅 بند نسب المدربين — جدول المستحقات والمبالغ المصروفة والمتبقية';
  styleDataCell(cTop, { bold: true, align: 'right', bg: 'FF0F766E', color: 'FFFFFFFF' });

  const cHeaders = [
    '#',
    'اسم المدرب / المدربة',
    'عدد المتدربين',
    'إجمالي الاشتراكات المدفوعة (د.ل)',
    'نسبة المدرب (%)',
    'المستحق الكلي (د.ل)',
    'المصروف له (د.ل)',
    'المتبقي (د.ل)'
  ];
  const chRow = ws3.getRow(6);
  chRow.height = 25;
  cHeaders.forEach((h, i) => {
    const cell = chRow.getCell(i + 1);
    cell.value = h;
    styleDataCell(cell, { bold: true, align: 'center', bg: 'FF115E59', color: 'FFFFFFFF' });
  });

  commissionsList.forEach((c, idx) => {
    const r = ws3.getRow(7 + idx);
    r.height = 22;
    const vals = [
      idx + 1,
      c.coachName,
      c.traineesCount,
      c.totalPaidFees,
      c.percent / 100,
      c.earned,
      c.paidOut,
      c.remaining
    ];
    vals.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      styleDataCell(cell, {
        bold: cIdx === 1 || cIdx === 5 || cIdx === 7,
        align: cIdx === 1 ? 'right' : 'center',
        bg: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF',
        numFmt: cIdx === 4 ? '0%' : cIdx >= 3 ? '#,##0.00' : null
      });
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const safeName = (club.name || 'club').replace(/[^\w\u0600-\u06FF-]+/g, '_');
  const fileName = `التقرير_المالي_A4_${safeName}_${new Date().toISOString().split('T')[0]}.xlsx`;

  if (shareMode) {
    return { buffer, fileName };
  }
  triggerBlobDownload(
    buffer,
    fileName,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  return true;
}

// ==================== 3. VISITOR LOG A4 EXCEL EXPORT ====================
export async function exportVisitorLogExcelA4(club, visitors) {
  if (typeof ExcelJS === 'undefined') return false;
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await getClubLogoDataUrl(club.logoDataUrl);
  const ws = wb.addWorksheet('سجل_الزوار_والأنشطة');
  applyA4PageSetup(ws, 'landscape', '1:6');
  addBrandedSheetHeader(
    wb,
    ws,
    logoDataUrl,
    club,
    'سجل الزوار والأنشطة الأمني للنظام',
    7,
    `إجمالي الأحداث المسجلة: ${visitors.length} حدث`
  );

  [6, 22, 14, 16, 34, 22, 24].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  ws.getRow(5).height = 23;
  ws.mergeCells(5, 1, 5, 7);
  const topBanner = ws.getCell(5, 1);
  topBanner.value = '👁️ بند المراقبة وسجل الدخول والعمليات المنفذة على النظام';
  styleDataCell(topBanner, { bold: true, align: 'right', bg: 'FF0F766E', color: 'FFFFFFFF' });

  const hRow = ws.getRow(6);
  hRow.height = 24;
  ['#', 'الوقت والتاريخ', 'رقم الجلسة', 'عنوان IP', 'الإجراء / النشاط', 'المستخدم', 'الجهاز / المتصفح'].forEach(
    (h, idx) => {
      const cell = hRow.getCell(idx + 1);
      cell.value = h;
      styleDataCell(cell, { bold: true, align: 'center', bg: 'FF115E59', color: 'FFFFFFFF' });
    }
  );

  visitors.forEach((v, idx) => {
    const r = ws.getRow(7 + idx);
    r.height = 21;
    const vals = [idx + 1, v.time || '', v.sessionId || '', v.ip || '—', v.action || '', v.user || '', v.device || ''];
    vals.forEach((val, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = val;
      styleDataCell(cell, {
        bold: cIdx === 4,
        align: cIdx === 4 || cIdx === 5 ? 'right' : 'center',
        bg: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF'
      });
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const fileName = `سجل_الزوار_A4_${new Date().toISOString().split('T')[0]}.xlsx`;
  triggerBlobDownload(
    buffer,
    fileName,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  return true;
}

// ==================== 4. SINGLE PAYMENT RECEIPT A4 EXCEL EXPORT ====================
export async function exportPaymentReceiptExcelA4(club, receipt) {
  if (typeof ExcelJS === 'undefined') return false;
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await getClubLogoDataUrl(club.logoDataUrl);
  const ws = wb.addWorksheet('إيصال_مالي');
  applyA4PageSetup(ws, 'portrait', '1:4');
  addBrandedSheetHeader(
    wb,
    ws,
    logoDataUrl,
    club,
    `${receipt.receiptKind} — رقم: ${receipt.receiptNo}`,
    4,
    `تاريخ ووقت الإصدار: ${receipt.dateTime}`
  );

  [24, 28, 22, 24].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  const rowsData = [
    ['رقم الإيصال المالي', receipt.receiptNo, 'تاريخ ووقت الدفع', receipt.dateTime],
    ['نوع السند', receipt.receiptKind, 'طريقة الدفع', receipt.paymentMethod],
    [receipt.partyLabel || 'الاسم', receipt.partyName, 'الرقم المرجعي / الباركود', receipt.partyId || '—'],
    ['البند / البيان', receipt.itemTitle, 'الموظف المستلم / المُصدر', receipt.issuedBy || 'الإدارة'],
    ['المبلغ الإجمالي (د.ل)', Number(receipt.totalAmount) || 0, 'المبلغ المدفوع الآن (د.ل)', Number(receipt.paidAmount) || 0],
    ['المبلغ المتبقي (د.ل)', Number(receipt.remainingAmount) || 0, 'الحالة المالية', Number(receipt.remainingAmount) > 0 ? 'متبقي عليه' : 'خالص الدفع']
  ];

  rowsData.forEach((pair, idx) => {
    const r = ws.getRow(6 + idx);
    r.height = 25;
    pair.forEach((val, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = val;
      const isLabel = cIdx === 0 || cIdx === 2;
      const isMoney = idx >= 4 && (cIdx === 1 || (idx === 4 && cIdx === 3));
      styleDataCell(cell, {
        bold: isLabel || idx >= 4,
        align: isLabel ? 'right' : 'center',
        bg: isLabel ? 'FFF0FDFA' : idx === 4 && cIdx === 3 ? 'FFD1FAE5' : 'FFFFFFFF',
        color: isLabel ? 'FF0F766E' : idx === 4 && cIdx === 3 ? 'FF065F46' : 'FF1E293B',
        numFmt: isMoney ? '#,##0.00' : null
      });
    });
  });

  // Amount in Arabic Words Row
  ws.getRow(12).height = 26;
  ws.mergeCells(12, 1, 12, 4);
  const wordsCell = ws.getCell(12, 1);
  wordsCell.value = `المبلغ كتابةً: ${receipt.amountInWords}`;
  styleDataCell(wordsCell, { bold: true, align: 'center', bg: 'FFCCFBF1', color: 'FF115E59' });

  // Signatures Row
  ws.getRow(14).height = 28;
  ws.mergeCells(14, 1, 14, 2);
  const sig1 = ws.getCell(14, 1);
  sig1.value = 'توقيع المستلم / أمين الصندوق: ............................';
  styleDataCell(sig1, { bold: true, align: 'center', bg: 'FFF8FAFC' });

  ws.mergeCells(14, 3, 14, 4);
  const sig2 = ws.getCell(14, 3);
  sig2.value = 'ختم واعتماد إدارة النادي: ............................';
  styleDataCell(sig2, { bold: true, align: 'center', bg: 'FFF8FAFC' });

  const buffer = await wb.xlsx.writeBuffer();
  const fileName = `إيصال_مالي_${receipt.receiptNo}.xlsx`;
  triggerBlobDownload(
    buffer,
    fileName,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  return true;
}

// ==================== ARABIC AMOUNT IN WORDS HELPER ====================
export function amountToArabicWords(amount) {
  const num = Number(normalizeDigits(amount)) || 0;
  const dinars = Math.floor(num);
  const dirhams = Math.round((num - dinars) * 1000);
  if (dinars === 0 && dirhams === 0) return 'فقط صفر دينار ليبي لا غير';

  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const teens = [
    'عشرة',
    'أحد عشر',
    'اثنا عشر',
    'ثلاثة عشر',
    'أربعة عشر',
    'خمسة عشر',
    'ستة عشر',
    'سبعة عشر',
    'ثمانية عشر',
    'تسعة عشر'
  ];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = [
    '',
    'مائة',
    'مائتان',
    'ثلاثمائة',
    'أربعمائة',
    'خمسمائة',
    'ستمائة',
    'سبعمائة',
    'ثمانمائة',
    'تسعمائة'
  ];

  function underThousand(n) {
    const parts = [];
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h > 0) parts.push(hundreds[h]);
    if (rem >= 10 && rem < 20) {
      parts.push(teens[rem - 10]);
    } else {
      const u = rem % 10;
      const t = Math.floor(rem / 10);
      if (u > 0) parts.push(ones[u]);
      if (t > 0) parts.push(tens[t]);
    }
    return parts.join(' و ');
  }

  let words = [];
  const thousands = Math.floor(dinars / 1000);
  const rest = dinars % 1000;
  if (thousands === 1) words.push('ألف');
  else if (thousands === 2) words.push('ألفان');
  else if (thousands >= 3 && thousands <= 10) words.push(`${underThousand(thousands)} آلاف`);
  else if (thousands > 10) words.push(`${underThousand(thousands)} ألف`);

  if (rest > 0) words.push(underThousand(rest));

  let result = 'فقط وقدره ';
  if (dinars > 0) {
    result += `${words.join(' و ')} دينار ليبي`;
  }
  if (dirhams > 0) {
    result += `${dinars > 0 ? ' و ' : ''}${dirhams} درهم`;
  }
  return result + ' لا غير';
}

function triggerBlobDownload(buffer, fileName, mimeType) {
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}


// ==================== 5. DETAILED COACH ACCOUNT STATEMENT A4 EXCEL EXPORT ====================
export async function exportCoachStatementExcelA4(club, coachSummary, trainees, payouts) {
  if (typeof ExcelJS === 'undefined') return false;
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await getClubLogoDataUrl(club.logoDataUrl);
  const ws = wb.addWorksheet('كشف_حساب_المدرب');
  applyA4PageSetup(ws, 'portrait', '1:4');
  addBrandedSheetHeader(
    wb,
    ws,
    logoDataUrl,
    club,
    `كشف حساب تفصيلي للمدرب/ة: ${coachSummary.coachName}`,
    6,
    `نسبة العمولة: ${coachSummary.percent}%  |  عدد المتدربين: ${coachSummary.traineesCount}  |  المتبقي المستحق: ${coachSummary.remaining.toFixed(2)} د.ل`
  );

  [6, 24, 18, 16, 16, 18].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  // Top KPI summary row
  ws.getRow(5).height = 24;
  ws.mergeCells(5, 1, 5, 6);
  const b1 = ws.getCell(5, 1);
  b1.value = '1️⃣ ملخص مستحقات المدرب من اشتراكات المتدربين';
  styleDataCell(b1, { bold: true, align: 'right', bg: 'FF0F766E', color: 'FFFFFFFF' });

  const kpiHeaders = ['إجمالي اشتراكات المتدربين', 'نسبة المدرب (%)', 'المستحق الكلي (د.ل)', 'المصروف للمدرب (د.ل)', 'المتبقي الصافي (د.ل)', 'الحالة'];
  const r6 = ws.getRow(6);
  r6.height = 24;
  kpiHeaders.forEach((h, i) => {
    const c = r6.getCell(i + 1);
    c.value = h;
    styleDataCell(c, { bold: true, align: 'center', bg: 'FF115E59', color: 'FFFFFFFF' });
  });

  const r7 = ws.getRow(7);
  r7.height = 24;
  [
    coachSummary.totalPaidFees,
    coachSummary.percent / 100,
    coachSummary.earned,
    coachSummary.paidOut,
    coachSummary.remaining,
    coachSummary.remaining > 0 ? 'يوجد متبقي' : 'خالص'
  ].forEach((val, idx) => {
    const c = r7.getCell(idx + 1);
    c.value = val;
    styleDataCell(c, {
      bold: true,
      align: 'center',
      bg: idx === 4 && coachSummary.remaining > 0 ? 'FFFEF3C7' : 'FFD1FAE5',
      numFmt: idx === 1 ? '0%' : idx !== 5 ? '#,##0.00' : null
    });
  });

  // Section 2: Trainees under this coach
  let cur = 9;
  ws.getRow(cur).height = 24;
  ws.mergeCells(cur, 1, cur, 6);
  const b2 = ws.getCell(cur, 1);
  b2.value = `2️⃣ قائمة المتدربين التابعين للمدرب (${trainees.length} متدرب)`;
  styleDataCell(b2, { bold: true, align: 'right', bg: 'FF0369A1', color: 'FFFFFFFF' });
  cur++;

  const tHeaders = ['#', 'اسم المشترك', 'الباقة', 'تاريخ الانتهاء', 'المدفوع (د.ل)', 'نصيب المدرب (د.ل)'];
  const thRow = ws.getRow(cur);
  thRow.height = 23;
  tHeaders.forEach((h, i) => {
    const c = thRow.getCell(i + 1);
    c.value = h;
    styleDataCell(c, { bold: true, align: 'center', bg: 'FFDBEAFE', color: 'FF1E40AF' });
  });
  cur++;

  trainees.forEach((m, idx) => {
    const r = ws.getRow(cur);
    r.height = 21;
    const paid = Number(m.paidAmount) || 0;
    const share = Number(((paid * coachSummary.percent) / 100).toFixed(2));
    [idx + 1, m.name, m.packageType || 'شهري', m.endDate || '—', paid, share].forEach((v, cIdx) => {
      const c = r.getCell(cIdx + 1);
      c.value = v;
      styleDataCell(c, {
        bold: cIdx === 1 || cIdx === 5,
        align: cIdx === 1 ? 'right' : 'center',
        bg: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF',
        numFmt: cIdx >= 4 ? '#,##0.00' : null
      });
    });
    cur++;
  });

  // Section 3: Payouts history
  cur += 1;
  ws.getRow(cur).height = 24;
  ws.mergeCells(cur, 1, cur, 6);
  const b3 = ws.getCell(cur, 1);
  b3.value = `3️⃣ سجل الدفعات المصروفة للمدرب (${payouts.length} دفعة)`;
  styleDataCell(b3, { bold: true, align: 'right', bg: 'FF92400E', color: 'FFFFFFFF' });
  cur++;

  const pHeaders = ['#', 'التاريخ', 'البيان', 'طريقة الدفع', 'المبلغ المصروف (د.ل)', 'ملاحظات'];
  const phRow = ws.getRow(cur);
  phRow.height = 23;
  pHeaders.forEach((h, i) => {
    const c = phRow.getCell(i + 1);
    c.value = h;
    styleDataCell(c, { bold: true, align: 'center', bg: 'FFFEF3C7', color: 'FF92400E' });
  });
  cur++;

  payouts.forEach((tx, idx) => {
    const r = ws.getRow(cur);
    r.height = 21;
    [idx + 1, tx.date, tx.title, tx.paymentMethod, Number(tx.totalAmount) || 0, tx.notes || '—'].forEach(
      (v, cIdx) => {
        const c = r.getCell(cIdx + 1);
        c.value = v;
        styleDataCell(c, {
          bold: cIdx === 4,
          align: cIdx === 2 || cIdx === 5 ? 'right' : 'center',
          bg: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF',
          numFmt: cIdx === 4 ? '#,##0.00' : null
        });
      }
    );
    cur++;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const safeCoach = coachSummary.coachName.replace(/[^\w؀-ۿ-]+/g, '_');
  const fileName = `كشف_حساب_المدرب_${safeCoach}_${new Date().toISOString().split('T')[0]}.xlsx`;
  triggerBlobDownload(
    buffer,
    fileName,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  return true;
}
