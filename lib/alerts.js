'use strict';
/** Alert vocabulary shared by the alert API (labels in English + Vietnamese). */

const ALERT_TYPES = {
  SOS:          { en: 'SOS button pressed',        vi: 'Người dùng nhấn nút SOS', urgent: true },
  FALL:         { en: 'Fall detected',             vi: 'Phát hiện té ngã',        urgent: true },
  HR_HIGH:      { en: 'Heart rate too high',       vi: 'Nhịp tim quá nhanh',      urgent: true },
  HR_LOW:       { en: 'Heart rate too low',        vi: 'Nhịp tim quá chậm',       urgent: true },
  HR_IRREGULAR: { en: 'Irregular heart rhythm',    vi: 'Nhịp tim không đều',      urgent: true },
  HR_REPORT:    { en: 'Heart-rate report',         vi: 'Báo cáo nhịp tim',        urgent: false },
  LOCATION:     { en: 'Location shared',           vi: 'Chia sẻ vị trí GPS',      urgent: false },
};

const DEVICES = { pendant: 'KITWRAP Pendant', wristband: 'KITWRAP Wristband' };

const validLocation = (lat, lng) =>
  typeof lat === 'number' && typeof lng === 'number' &&
  Number.isFinite(lat) && Number.isFinite(lng) &&
  lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

module.exports = { ALERT_TYPES, DEVICES, validLocation };
