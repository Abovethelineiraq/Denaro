/**
 * Denaro Restaurant — Event Night Food Evaluation
 * Google Apps Script Auto-Sync Webhook (Code.gs)
 *
 * SETUP INSTRUCTIONS:
 * 1. Open Google Sheets (https://sheets.new) and name it "Denaro Event Night — Evaluations".
 * 2. Click Extensions -> Apps Script.
 * 3. Delete any existing code and paste this entire script, then click Save.
 * 4. Click Deploy -> New deployment -> Select type: "Web app".
 * 5. Execute as: "Me" | Who has access: "Anyone".
 * 6. Click Deploy, authorize permissions, and copy the Web App URL (https://script.google.com/macros/s/.../exec).
 * 7. Paste that URL into the Denaro Owner Dashboard -> "Excel & Sheets Sync" tab (or GOOGLE_SHEETS_WEBHOOK_URL in .env).
 */

var SHEET_EVALUATIONS = 'Evaluations';
var SHEET_DISH_SUMMARY = 'Dish Summary';
var SHEET_SUGGESTIONS = 'Suggestions & Notes';

var DISH_COLUMNS = [
  { id: 'fattoush', en: 'Fattoush', ar: 'فتوش' },
  { id: 'tabbouleh', en: 'Tabbouleh', ar: 'تبولة' },
  { id: 'potatoes_coriander', en: 'Potatoes with Coriander', ar: 'بطاطا بالكزبرة' },
  { id: 'chicken_liver', en: 'Chicken Liver', ar: 'كبد دجاج' },
  { id: 'lamb_sausages', en: 'Lamb Sausages', ar: 'نقانق اللحم' },
  { id: 'cheese_rolls', en: 'Cheese Rolls', ar: 'برك جبنة' },
  { id: 'che_kofta', en: 'Che Kofta', ar: 'شي كوفتا' },
  { id: 'main_pistachio_rice', en: 'Main Dish (Chicken & Pistachio)', ar: 'الطبق الرئيسي (رز ودجاج بصلصة الفستق)' }
];

function doGet(e) {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, service: 'Denaro Event Night Sheets Webhook', sheets: [SHEET_EVALUATIONS, SHEET_DISH_SUMMARY, SHEET_SUGGESTIONS] })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureWorkbookStructure_(ss);

    if (payload.action === 'ping') {
      return jsonResponse_({ ok: true, message: 'Connected to Google Sheet: ' + ss.getName() });
    }

    if (payload.action === 'sync_all' && Array.isArray(payload.evaluations)) {
      rebuildAllSheets_(ss, payload.evaluations);
      return jsonResponse_({ ok: true, syncedCount: payload.evaluations.length });
    }

    if (payload.action === 'append_evaluation' && payload.evaluation) {
      upsertEvaluationRow_(ss, payload.evaluation);
      refreshDashboardSummary_(ss);
      return jsonResponse_({ ok: true, id: payload.evaluation.id });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function ensureWorkbookStructure_(ss) {
  var evalSheet = ss.getSheetByName(SHEET_EVALUATIONS);
  if (!evalSheet) {
    evalSheet = ss.insertSheet(SHEET_EVALUATIONS);
  }
  if (evalSheet.getLastRow() === 0) {
    var headers = [
      'ID', 'Submitted At', 'Guest Name', 'Table', 'Language',
      'Overall Rating', 'Taste', 'Service', 'Ambiance', 'Presentation', 'Would Recommend'
    ];
    for (var i = 0; i < DISH_COLUMNS.length; i++) {
      headers.push(DISH_COLUMNS[i].en + ' / ' + DISH_COLUMNS[i].ar);
    }
    headers.push('Guest Suggestion / الاقتراحات');
    headers.push('Dish Tasting Notes');

    evalSheet.appendRow(headers);
    evalSheet.setFrozenRows(1);
    var headerRange = evalSheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#141210');
    headerRange.setFontColor('#FAF9F6');
    headerRange.setFontWeight('bold');
  }

  var summarySheet = ss.getSheetByName(SHEET_DISH_SUMMARY);
  if (!summarySheet) {
    summarySheet = ss.insertSheet(SHEET_DISH_SUMMARY);
    refreshDashboardSummary_(ss);
  }

  var sugSheet = ss.getSheetByName(SHEET_SUGGESTIONS);
  if (!sugSheet) {
    sugSheet = ss.insertSheet(SHEET_SUGGESTIONS);
    sugSheet.appendRow(['Submitted At', 'Guest Name', 'Table', 'Overall Rating', 'Suggestion / الاقتراح']);
    sugSheet.setFrozenRows(1);
    sugSheet.getRange(1, 1, 1, 5).setBackground('#141210').setFontColor('#FAF9F6').setFontWeight('bold');
  }
}

function buildEvaluationRow_(ev) {
  var row = [
    ev.id || '',
    ev.createdAt || new Date().toISOString(),
    ev.guestName || 'Event Guest',
    ev.tableNumber || 'VIP',
    (ev.language || 'en').toUpperCase(),
    Number(ev.overallRating || 0),
    Number((ev.aspects && ev.aspects.taste) || 0),
    Number((ev.aspects && ev.aspects.service) || 0),
    Number((ev.aspects && ev.aspects.ambiance) || 0),
    Number((ev.aspects && ev.aspects.presentation) || 0),
    ev.wouldRecommend ? 'Yes' : 'No'
  ];

  var dishNotes = [];
  var dishRatings = ev.dishRatings || {};
  for (var i = 0; i < DISH_COLUMNS.length; i++) {
    var d = DISH_COLUMNS[i];
    var entry = dishRatings[d.id];
    row.push(entry && entry.rating ? Number(entry.rating) : '');
    if (entry && entry.note) {
      dishNotes.push(d.en + ': ' + entry.note);
    }
  }

  row.push(ev.suggestion || '');
  row.push(dishNotes.join(' | '));
  return row;
}

function upsertEvaluationRow_(ss, ev) {
  var evalSheet = ss.getSheetByName(SHEET_EVALUATIONS);
  var lastRow = evalSheet.getLastRow();
  var rowData = buildEvaluationRow_(ev);

  if (lastRow > 1) {
    var ids = evalSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (ids[i][0] === ev.id) {
        evalSheet.getRange(i + 2, 1, 1, rowData.length).setValues([rowData]);
        return;
      }
    }
  }

  evalSheet.appendRow(rowData);

  if (ev.suggestion && String(ev.suggestion).trim().length > 0) {
    var sugSheet = ss.getSheetByName(SHEET_SUGGESTIONS);
    sugSheet.appendRow([
      ev.createdAt || new Date().toISOString(),
      ev.guestName || 'Event Guest',
      ev.tableNumber || 'VIP',
      Number(ev.overallRating || 0),
      ev.suggestion
    ]);
  }
}

function rebuildAllSheets_(ss, evaluations) {
  var evalSheet = ss.getSheetByName(SHEET_EVALUATIONS);
  if (evalSheet.getLastRow() > 1) {
    evalSheet.getRange(2, 1, evalSheet.getLastRow() - 1, evalSheet.getLastColumn()).clearContent();
  }
  var sugSheet = ss.getSheetByName(SHEET_SUGGESTIONS);
  if (sugSheet.getLastRow() > 1) {
    sugSheet.getRange(2, 1, sugSheet.getLastRow() - 1, sugSheet.getLastColumn()).clearContent();
  }

  var evalRows = [];
  var sugRows = [];
  for (var i = 0; i < evaluations.length; i++) {
    var ev = evaluations[i];
    evalRows.push(buildEvaluationRow_(ev));
    if (ev.suggestion && String(ev.suggestion).trim().length > 0) {
      sugRows.push([
        ev.createdAt || '',
        ev.guestName || 'Event Guest',
        ev.tableNumber || 'VIP',
        Number(ev.overallRating || 0),
        ev.suggestion
      ]);
    }
  }

  if (evalRows.length > 0) {
    evalSheet.getRange(2, 1, evalRows.length, evalRows[0].length).setValues(evalRows);
  }
  if (sugRows.length > 0) {
    sugSheet.getRange(2, 1, sugRows.length, 5).setValues(sugRows);
  }

  refreshDashboardSummary_(ss);
}

function refreshDashboardSummary_(ss) {
  var summarySheet = ss.getSheetByName(SHEET_DISH_SUMMARY);
  summarySheet.clear();

  summarySheet.getRange('A1:E1').merge().setValue('DENARO RESTAURANT — EVENT NIGHT CULINARY ANALYTICS');
  summarySheet.getRange('A1').setFontSize(14).setFontWeight('bold').setBackground('#141210').setFontColor('#FAF9F6');

  summarySheet.getRange('A3').setValue('Total Guest Responses');
  summarySheet.getRange('B3').setFormula('=COUNTA(Evaluations!A2:A)');
  summarySheet.getRange('A4').setValue('Overall Restaurant Rating (Avg / 5)');
  summarySheet.getRange('B4').setFormula('=IFERROR(AVERAGE(Evaluations!F2:F), 0)');
  summarySheet.getRange('B4').setNumberFormat('0.00');
  summarySheet.getRange('A5').setValue('Recommendation Rate');
  summarySheet.getRange('B5').setFormula('=IFERROR(COUNTIF(Evaluations!K2:K,"Yes")/COUNTA(Evaluations!A2:A), 0)');
  summarySheet.getRange('B5').setNumberFormat('0.0%');

  summarySheet.getRange('A7:E7').setValues([['Dish (EN)', 'Dish (AR)', 'Responses', 'Average Rating', '5-Star Share']]);
  summarySheet.getRange('A7:E7').setBackground('#B08D57').setFontColor('#FFFFFF').setFontWeight('bold');

  for (var i = 0; i < DISH_COLUMNS.length; i++) {
    var colIndex = 12 + i; // Columns L..S in Evaluations
    var colLetter = columnToLetter_(colIndex);
    var r = 8 + i;
    summarySheet.getRange(r, 1).setValue(DISH_COLUMNS[i].en);
    summarySheet.getRange(r, 2).setValue(DISH_COLUMNS[i].ar);
    summarySheet.getRange(r, 3).setFormula('=COUNT(Evaluations!' + colLetter + '2:' + colLetter + ')');
    summarySheet.getRange(r, 4).setFormula('=IFERROR(AVERAGE(Evaluations!' + colLetter + '2:' + colLetter + '), 0)');
    summarySheet.getRange(r, 4).setNumberFormat('0.00');
    summarySheet.getRange(r, 5).setFormula('=IFERROR(COUNTIF(Evaluations!' + colLetter + '2:' + colLetter + ', 5)/COUNT(Evaluations!' + colLetter + '2:' + colLetter + '), 0)');
    summarySheet.getRange(r, 5).setNumberFormat('0.0%');
  }

  summarySheet.autoResizeColumns(1, 5);
}

function columnToLetter_(column) {
  var temp, letter = '';
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
