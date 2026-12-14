import ExcelJS from 'exceljs';
import { computeDashboardMetrics } from '../src/shared/analytics.ts';
import { DENARO_MENU_DISHES } from '../src/shared/menu.ts';
import type { EvaluationSubmission } from '../src/shared/types.ts';

function styleHeaderRow(row: ExcelJS.Row, bgArgb = 'FF141210', fgArgb = 'FFFAF9F6') {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgArgb },
    };
    cell.font = {
      bold: true,
      color: { argb: fgArgb },
      size: 11,
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFB08D57' } },
    };
  });
}

export async function generateDenaroWorkbookBuffer(
  evaluations: EvaluationSubmission[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Denaro Restaurant';
  workbook.created = new Date();

  const metrics = computeDashboardMetrics(evaluations);

  // Sheet 1: Executive Summary
  const summarySheet = workbook.addWorksheet('Executive Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 38 },
    { header: 'Value', key: 'value', width: 28 },
    { header: 'Notes', key: 'notes', width: 42 },
  ];
  styleHeaderRow(summarySheet.getRow(1));

  summarySheet.addRows([
    {
      metric: 'Restaurant / Venue',
      value: 'Denaro Restaurant — Erbil',
      notes: 'World Trade Centre, Gulan St',
    },
    {
      metric: 'Total Guest Evaluations',
      value: metrics.totalResponses,
      notes: 'Filtered responses included in export',
    },
    {
      metric: 'Overall Restaurant Rating',
      value: Number(metrics.averageOverallRating.toFixed(2)),
      notes: 'Scale 1.00 - 5.00',
    },
    {
      metric: 'Guest Recommendation Rate',
      value: `${metrics.recommendationRate}%`,
      notes: 'Would recommend Denaro Event Night',
    },
    {
      metric: 'Written Suggestions Count',
      value: metrics.suggestionCount,
      notes: 'See Suggestions & Notes tab',
    },
    {
      metric: 'Flavor & Culinary Craft (Avg)',
      value: Number(metrics.aspectAverages.taste.toFixed(2)),
      notes: 'Hospitality pillar',
    },
    {
      metric: 'Service & Hospitality (Avg)',
      value: Number(metrics.aspectAverages.service.toFixed(2)),
      notes: 'Hospitality pillar',
    },
    {
      metric: 'Ambiance & Music (Avg)',
      value: Number(metrics.aspectAverages.ambiance.toFixed(2)),
      notes: 'Hospitality pillar',
    },
    {
      metric: 'Plating & Presentation (Avg)',
      value: Number(metrics.aspectAverages.presentation.toFixed(2)),
      notes: 'Hospitality pillar',
    },
    {
      metric: 'Highest Rated Dish',
      value: metrics.topDish
        ? `${metrics.topDish.dish.nameEn} (${metrics.topDish.averageRating}/5)`
        : '—',
      notes: metrics.topDish ? metrics.topDish.dish.nameAr : '',
    },
    {
      metric: 'Needs Attention Dish',
      value: metrics.lowestDish
        ? `${metrics.lowestDish.dish.nameEn} (${metrics.lowestDish.averageRating}/5)`
        : '—',
      notes: metrics.lowestDish ? metrics.lowestDish.dish.nameAr : '',
    },
  ]);

  // Sheet 2: Dish Analytics
  const dishSheet = workbook.addWorksheet('Dish Analytics');
  dishSheet.columns = [
    { header: 'Dish (English)', key: 'nameEn', width: 40 },
    { header: 'Dish (Arabic)', key: 'nameAr', width: 36 },
    { header: 'Course', key: 'course', width: 16 },
    { header: 'Responses', key: 'count', width: 13 },
    { header: 'Average Rating', key: 'avg', width: 16 },
    { header: '5★', key: 's5', width: 8 },
    { header: '4★', key: 's4', width: 8 },
    { header: '3★', key: 's3', width: 8 },
    { header: '2★', key: 's2', width: 8 },
    { header: '1★', key: 's1', width: 8 },
  ];
  styleHeaderRow(dishSheet.getRow(1), 'FFB08D57', 'FFFFFFFF');

  for (const item of metrics.dishSummaries) {
    dishSheet.addRow({
      nameEn: item.dish.nameEn,
      nameAr: item.dish.nameAr,
      course: item.dish.course,
      count: item.responseCount,
      avg: Number(item.averageRating.toFixed(2)),
      s5: item.distribution[5],
      s4: item.distribution[4],
      s3: item.distribution[3],
      s2: item.distribution[2],
      s1: item.distribution[1],
    });
  }

  // Sheet 3: Guest Evaluations
  const evalSheet = workbook.addWorksheet('Guest Evaluations');
  evalSheet.columns = [
    { header: 'ID', key: 'id', width: 16 },
    { header: 'Submitted At', key: 'createdAt', width: 24 },
    { header: 'Guest Name', key: 'guestName', width: 24 },
    { header: 'Table', key: 'tableNumber', width: 12 },
    { header: 'Lang', key: 'language', width: 8 },
    { header: 'Overall', key: 'overallRating', width: 10 },
    { header: 'Taste', key: 'taste', width: 10 },
    { header: 'Service', key: 'service', width: 10 },
    { header: 'Ambiance', key: 'ambiance', width: 10 },
    { header: 'Presentation', key: 'presentation', width: 12 },
    { header: 'Recommend', key: 'recommend', width: 12 },
    ...DENARO_MENU_DISHES.map((d) => ({
      header: `${d.nameEn} / ${d.nameAr}`,
      key: d.id,
      width: 24,
    })),
    { header: 'Guest Suggestion', key: 'suggestion', width: 46 },
    { header: 'Sheet Status', key: 'sheetSyncStatus', width: 14 },
  ];
  styleHeaderRow(evalSheet.getRow(1));

  for (const ev of evaluations) {
    const rowObj: Record<string, unknown> = {
      id: ev.id,
      createdAt: ev.createdAt,
      guestName: ev.guestName,
      tableNumber: ev.tableNumber,
      language: ev.language.toUpperCase(),
      overallRating: ev.overallRating,
      taste: ev.aspects.taste,
      service: ev.aspects.service,
      ambiance: ev.aspects.ambiance,
      presentation: ev.aspects.presentation,
      recommend: ev.wouldRecommend ? 'Yes' : 'No',
      suggestion: ev.suggestion,
      sheetSyncStatus: ev.sheetSyncStatus,
    };
    for (const d of DENARO_MENU_DISHES) {
      rowObj[d.id] = ev.dishRatings[d.id]?.rating ?? '';
    }
    evalSheet.addRow(rowObj);
  }

  // Sheet 4: Suggestions & Dish Notes
  const notesSheet = workbook.addWorksheet('Suggestions & Notes');
  notesSheet.columns = [
    { header: 'Type', key: 'type', width: 18 },
    { header: 'Submitted At', key: 'createdAt', width: 24 },
    { header: 'Guest Name', key: 'guestName', width: 22 },
    { header: 'Table', key: 'tableNumber', width: 12 },
    { header: 'Target / Dish', key: 'target', width: 32 },
    { header: 'Rating', key: 'rating', width: 10 },
    { header: 'Comment / Suggestion', key: 'comment', width: 58 },
  ];
  styleHeaderRow(notesSheet.getRow(1));

  for (const ev of evaluations) {
    if (ev.suggestion.trim()) {
      notesSheet.addRow({
        type: 'General Suggestion',
        createdAt: ev.createdAt,
        guestName: ev.guestName,
        tableNumber: ev.tableNumber,
        target: 'Denaro Restaurant',
        rating: ev.overallRating,
        comment: ev.suggestion,
      });
    }
    for (const d of DENARO_MENU_DISHES) {
      const entry = ev.dishRatings[d.id];
      if (entry?.note && entry.note.trim()) {
        notesSheet.addRow({
          type: 'Dish Tasting Note',
          createdAt: ev.createdAt,
          guestName: ev.guestName,
          tableNumber: ev.tableNumber,
          target: `${d.nameEn} / ${d.nameAr}`,
          rating: entry.rating,
          comment: entry.note,
        });
      }
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateDenaroCsv(evaluations: EvaluationSubmission[]): string {
  const headers = [
    'ID',
    'Submitted At',
    'Guest Name',
    'Table',
    'Language',
    'Overall Rating',
    'Taste',
    'Service',
    'Ambiance',
    'Presentation',
    'Recommend',
    ...DENARO_MENU_DISHES.map((d) => `${d.nameEn} (${d.nameAr})`),
    'Guest Suggestion',
    'Dish Tasting Notes',
    'Sheet Sync Status',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const ev of evaluations) {
    const notes = DENARO_MENU_DISHES.map((d) => {
      const n = ev.dishRatings[d.id]?.note;
      return n ? `${d.nameEn}: ${n}` : '';
    })
      .filter(Boolean)
      .join(' | ');

    const row = [
      ev.id,
      ev.createdAt,
      ev.guestName,
      ev.tableNumber,
      ev.language.toUpperCase(),
      ev.overallRating,
      ev.aspects.taste,
      ev.aspects.service,
      ev.aspects.ambiance,
      ev.aspects.presentation,
      ev.wouldRecommend ? 'Yes' : 'No',
      ...DENARO_MENU_DISHES.map((d) => ev.dishRatings[d.id]?.rating ?? ''),
      ev.suggestion,
      notes,
      ev.sheetSyncStatus,
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
