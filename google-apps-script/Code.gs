/**
 * Google Apps Script — SỔ ĐIỂM & QUẢN LÝ HỌC SINH TIẾNG ANH 12 (V3)
 * - Sheet "SoDiem": Mỗi học sinh 1 dòng (theo Mã học sinh / SĐT), tự động GHI ĐÈ điểm mới nhất vào đúng cột bài học khi học sinh làm lại.
 * - Sheet "LichSuNopBai": Lưu lịch sử từng lần nộp bài.
 * - Sheet "DanhSachHocSinh": Lưu danh sách tài khoản học sinh (Họ tên, SĐT, Lớp, Mật khẩu).
 *
 * Hướng dẫn triển khai:
 * 1. Mở Google Sheet -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Dán toàn bộ code này vào Code.gs và Lưu.
 * 3. Nhấn Triển khai (Deploy) -> Triển khai mới (New deployment) -> Loại: Ứng dụng web (Web app).
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 4. Sao chép URL Web App và dán vào nút "⚙ Google Sheet" trên web (bằng tài khoản giáo viên).
 */

const SHEET_GRADEBOOK = 'SoDiem';
const SHEET_HISTORY = 'LichSuNopBai';
const SHEET_STUDENTS = 'DanhSachHocSinh';

const UNIT_IDS = ['unit5', 'unit6', 'unit7', 'unit8', 'unit9', 'unit10'];
const PART_KEYS = [
  { id: 'vocab', label: 'Vocab' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading' },
  { id: 'writing', label: 'Writing' },
  { id: 'speaking', label: 'Speaking' }
];

function buildGradebookHeaders() {
  const headers = ['Số điện thoại', 'Họ và tên', 'Lớp', 'Cập nhật lúc', 'Tiến độ (phần)'];
  UNIT_IDS.forEach(uid => {
    const uLabel = uid.toUpperCase();
    PART_KEYS.forEach(p => {
      headers.push(uLabel + ' - ' + p.label);
    });
  });
  return headers;
}

function getOrCreateGradebookSheet(ss) {
  let sheet = ss.getSheetByName(SHEET_GRADEBOOK);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_GRADEBOOK);
    const headers = buildGradebookHeaders();
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#1d4ed8').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(3);
  }
  return sheet;
}

function normalizePhoneText(val) {
  return String(val || '').replace(/^'/, '').replace(/[\s.\-]/g, '').trim();
}

function upsertGradebook(ss, data) {
  const sheet = getOrCreateGradebookSheet(ss);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const phone = normalizePhoneText(data.phone);
  if (!phone) return;

  const uLabel = String(data.unitId || '').toUpperCase();
  const partObj = PART_KEYS.find(p => p.id === data.partId);
  const colHeader = partObj ? (uLabel + ' - ' + partObj.label) : '';
  const targetColIdx = colHeader ? headers.indexOf(colHeader) + 1 : -1;

  const lastRow = sheet.getLastRow();
  let rowIdx = -1;
  if (lastRow >= 2) {
    const phones = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < phones.length; i++) {
      if (normalizePhoneText(phones[i][0]) === phone) {
        rowIdx = i + 2;
        break;
      }
    }
  }

  if (rowIdx === -1) {
    const newRow = new Array(headers.length).fill('');
    newRow[0] = "'" + phone;
    newRow[1] = data.fullName || '';
    newRow[2] = data.className || '';
    newRow[3] = data.timestamp || new Date().toISOString();
    newRow[4] = 0;
    sheet.appendRow(newRow);
    rowIdx = sheet.getLastRow();
  } else {
    if (data.fullName) sheet.getRange(rowIdx, 2).setValue(data.fullName);
    if (data.className) sheet.getRange(rowIdx, 3).setValue(data.className);
    sheet.getRange(rowIdx, 4).setValue(data.timestamp || new Date().toISOString());
  }

  // Ghi đè điểm mới nhất vào đúng cột bài học
  if (targetColIdx > 0) {
    let cellText = '';
    if (data.score !== undefined && data.total !== undefined) {
      cellText = data.score + '/' + data.total + ' (' + (data.percent || 0) + '%)';
    } else {
      cellText = data.status || 'Đã xong';
    }
    if (data.listeningMode) {
      cellText += ' [' + data.listeningMode + ']';
    }
    sheet.getRange(rowIdx, targetColIdx).setValue(cellText);
  }

  // Đếm tổng số phần đã có điểm của học sinh
  const rowVals = sheet.getRange(rowIdx, 6, 1, headers.length - 5).getValues()[0];
  const doneCount = rowVals.filter(v => String(v).trim() !== '').length;
  sheet.getRange(rowIdx, 5).setValue(doneCount + '/' + (UNIT_IDS.length * PART_KEYS.length));
}

function appendHistory(ss, data) {
  let sheet = ss.getSheetByName(SHEET_HISTORY);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_HISTORY);
    sheet.appendRow([
      'Thời gian', 'Phiên bản', 'Họ và tên', 'Số điện thoại', 'Lớp',
      'Unit', 'Phần', 'Chế độ nghe', 'Điểm số', 'Tổng câu', 'Phần trăm (%)'
    ]);
    sheet.getRange(1, 1, 1, 11).setFontWeight('bold');
  }
  sheet.appendRow([
    data.timestamp || new Date().toISOString(),
    data.appVersion || 'V3',
    data.fullName || '',
    "'" + normalizePhoneText(data.phone),
    data.className || '',
    data.unitTitle || data.unitId || '',
    data.partName || data.partId || '',
    data.listeningMode || '',
    data.score !== undefined ? data.score : '',
    data.total !== undefined ? data.total : '',
    data.percent !== undefined ? data.percent : ''
  ]);
}

function syncStudentsToSheet(ss, students) {
  let sheet = ss.getSheetByName(SHEET_STUDENTS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_STUDENTS);
    sheet.appendRow(['Số điện thoại', 'Họ và tên', 'Lớp', 'Mật khẩu']);
    sheet.getRange(1, 1, 1, 4).setFontWeight('bold').setBackground('#1d4ed8').setFontColor('#ffffff');
  }
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, 4).clearContent();
  }
  if (Array.isArray(students) && students.length > 0) {
    const rows = students.map(s => [
      "'" + normalizePhoneText(s.phone),
      s.fullName || '',
      s.className || '',
      String(s.password || '123456')
    ]);
    sheet.getRange(2, 1, rows.length, 4).setValues(rows);
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(raw);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (data.action === 'syncStudents') {
      syncStudentsToSheet(ss, data.students || []);
    } else {
      upsertGradebook(ss, data);
      appendHistory(ss, data);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : '';
  if (action === 'students') {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_STUDENTS);
    const students = [];
    if (sheet && sheet.getLastRow() >= 2) {
      const vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
      vals.forEach(r => {
        const phone = normalizePhoneText(r[0]);
        if (phone) {
          students.push({
            phone: phone,
            fullName: String(r[1] || ''),
            className: String(r[2] || ''),
            password: String(r[3] || '123456')
          });
        }
      });
    }
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, students: students }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, service: 'English 10 V3 Gradebook & Students Sync' }))
    .setMimeType(ContentService.MimeType.JSON);
}
