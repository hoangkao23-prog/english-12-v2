/**
 * js/sheets.js — Quản lý tài khoản (HS/GV), phân quyền Admin, danh sách HS & đồng bộ Google Sheets
 * Phiên bản: V3
 */
window.AppStorage = (function () {
  const APP_VERSION = 'V3';
  const PROFILE_KEY = 'eng12_v2_current_student';
  const PROGRESS_PREFIX = 'eng12_v2_progress_';
  const WEBHOOK_KEY = 'eng12_v2_sheets_webhook';
  const STUDENTS_KEY = 'eng12_v2_students';

  const TEACHERS = {
    '0971231272': { name: 'Thầy Cao Xuân Hoàng', isAdmin: true },
    '0981539348': { name: 'Thầy Nguyễn Hoài Anh', isAdmin: true }
  };
  const TEACHER_PASS = '@123456';
  const DEFAULT_STUDENT_PASS = '123456';

  // Thầy/cô có thể dán sẵn URL Google Apps Script Web App vào đây trước khi deploy Vercel:
  const DEFAULT_WEBHOOK_URL = '';

  function normalizePhone(phone) {
    return String(phone || '').replace(/[\s.\-]/g, '').trim();
  }

  function isTeacherPhone(phone) {
    return Boolean(TEACHERS[normalizePhone(phone)]);
  }

  function getTeacherInfo(phone) {
    return TEACHERS[normalizePhone(phone)] || null;
  }

  function getTeacherName(phone) {
    const info = getTeacherInfo(phone);
    return info ? info.name : '';
  }

  function isTeacher(user) {
    return Boolean(user && user.role === 'teacher' && isTeacherPhone(user.phone));
  }

  function isAdminTeacher(user) {
    if (!isTeacher(user)) return false;
    const info = getTeacherInfo(user.phone);
    return Boolean(info && info.isAdmin);
  }

  function getStudentsList() {
    try {
      const raw = localStorage.getItem(STUDENTS_KEY);
      if (!raw && Array.isArray(window.STUDENTS_SEED) && window.STUDENTS_SEED.length) {
        const seeded = window.STUDENTS_SEED.map(s => ({
          fullName: String(s.fullName || '').trim(),
          phone: normalizePhone(s.phone),
          className: String(s.className || '').trim(),
          password: DEFAULT_STUDENT_PASS,
          updatedAt: new Date().toISOString()
        }));
        localStorage.setItem(STUDENTS_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveStudentsList(list) {
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(list || []));
  }

  function findStudentAccount(phone) {
    const norm = normalizePhone(phone);
    return getStudentsList().find(s => normalizePhone(s.phone) === norm) || null;
  }

  function upsertStudentAccount({ fullName, phone, className, password }) {
    const norm = normalizePhone(phone);
    if (!norm || !fullName) return null;
    const list = getStudentsList();
    const record = {
      fullName: String(fullName).trim(),
      phone: norm,
      className: String(className || '').trim(),
      password: String(password || DEFAULT_STUDENT_PASS).trim() || DEFAULT_STUDENT_PASS,
      updatedAt: new Date().toISOString()
    };
    const idx = list.findIndex(s => normalizePhone(s.phone) === norm);
    if (idx >= 0) list[idx] = record;
    else list.push(record);
    saveStudentsList(list);
    return record;
  }

  function deleteStudentAccount(phone) {
    const norm = normalizePhone(phone);
    const list = getStudentsList().filter(s => normalizePhone(s.phone) !== norm);
    saveStudentsList(list);
    return list;
  }

  function importStudentsBulk(rows) {
    const list = getStudentsList();
    let added = 0;
    let updated = 0;
    rows.forEach(r => {
      const norm = normalizePhone(r.phone);
      const name = String(r.fullName || '').trim();
      if (!norm || !name) return;
      const record = {
        fullName: name,
        phone: norm,
        className: String(r.className || '').trim(),
        password: String(r.password || DEFAULT_STUDENT_PASS).trim() || DEFAULT_STUDENT_PASS,
        updatedAt: new Date().toISOString()
      };
      const idx = list.findIndex(s => normalizePhone(s.phone) === norm);
      if (idx >= 0) {
        list[idx] = record;
        updated++;
      } else {
        list.push(record);
        added++;
      }
    });
    saveStudentsList(list);
    return { added, updated, total: list.length };
  }

  function authenticateUser(fullName, phone, password, className) {
    const normPhone = normalizePhone(phone);
    const cleanName = String(fullName || '').trim();
    const cleanClass = String(className || '').trim();

    if (!normPhone) {
      return { ok: false, error: 'Vui lòng nhập Mã học sinh hoặc SĐT giáo viên.' };
    }

    if (isTeacherPhone(normPhone)) {
      if (password !== TEACHER_PASS) {
        return { ok: false, error: 'Mật khẩu giáo viên không chính xác!' };
      }
      const tInfo = getTeacherInfo(normPhone);
      const user = {
        fullName: cleanName || tInfo.name,
        phone: normPhone,
        className: 'Giáo viên',
        role: 'teacher',
        isAdmin: tInfo.isAdmin,
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(user));
      return { ok: true, user };
    }

    // Học sinh
    const existing = findStudentAccount(normPhone);
    const expectedPass = existing ? (existing.password || DEFAULT_STUDENT_PASS) : DEFAULT_STUDENT_PASS;
    if (String(password || '') !== expectedPass) {
      return {
        ok: false,
        error: existing
          ? 'Mật khẩu học sinh không chính xác!'
          : `Mật khẩu không chính xác! (Mật khẩu ngầm định: ${DEFAULT_STUDENT_PASS})`
      };
    }

    const finalName = existing ? existing.fullName : cleanName;
    const finalClass = existing ? (existing.className || cleanClass) : cleanClass;
    if (!finalName) {
      return { ok: false, error: 'Vui lòng nhập Họ và tên.' };
    }

    const user = {
      fullName: finalName,
      phone: normPhone,
      className: finalClass,
      role: 'student',
      isAdmin: false,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(user));
    return { ok: true, user };
  }

  function getWebhookUrl() {
    return localStorage.getItem(WEBHOOK_KEY) || DEFAULT_WEBHOOK_URL;
  }

  function setWebhookUrl(url) {
    localStorage.setItem(WEBHOOK_KEY, (url || '').trim());
  }

  function getStudent() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearStudent() {
    localStorage.removeItem(PROFILE_KEY);
  }

  function getProgressKey(phone) {
    return PROGRESS_PREFIX + (phone || 'guest').replace(/\s+/g, '');
  }

  function getProgress(phone) {
    try {
      const raw = localStorage.getItem(getProgressKey(phone));
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return {
      appVersion: APP_VERSION,
      units: {}
    };
  }

  function saveProgress(phone, progress) {
    localStorage.setItem(getProgressKey(phone), JSON.stringify(progress));
  }

  async function syncToGoogleSheet(payload) {
    const url = getWebhookUrl();
    if (!url) {
      return { synced: false, reason: 'NO_URL' };
    }
    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          ...payload,
          appVersion: APP_VERSION,
          timestamp: new Date().toISOString()
        })
      });
      return { synced: true };
    } catch (err) {
      console.error('Google Sheet sync error:', err);
      return { synced: false, reason: String(err) };
    }
  }

  async function syncStudentsToGoogleSheet(list) {
    return syncToGoogleSheet({
      action: 'syncStudents',
      students: list || getStudentsList()
    });
  }

  async function fetchStudentsFromGoogleSheet() {
    const url = getWebhookUrl();
    if (!url) return null;
    try {
      const sep = url.includes('?') ? '&' : '?';
      const resp = await fetch(url + sep + 'action=students');
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data && data.ok && Array.isArray(data.students)) {
        importStudentsBulk(data.students);
        return data.students;
      }
    } catch { /* ignore CORS/network */ }
    return null;
  }

  return {
    APP_VERSION,
    DEFAULT_STUDENT_PASS,
    normalizePhone,
    isTeacherPhone,
    getTeacherName,
    isTeacher,
    isAdminTeacher,
    getStudentsList,
    saveStudentsList,
    findStudentAccount,
    upsertStudentAccount,
    deleteStudentAccount,
    importStudentsBulk,
    authenticateUser,
    getWebhookUrl,
    setWebhookUrl,
    getStudent,
    clearStudent,
    getProgress,
    saveProgress,
    syncToGoogleSheet,
    syncStudentsToGoogleSheet,
    fetchStudentsFromGoogleSheet
  };
})();
