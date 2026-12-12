const { cacheMs } = require("../config");

// Satu cache di memori per sumber: segar 5 menit, satu pengambilan berjalan
// untuk semua pengunjung, dan data lama tetap disajikan bila sumber gagal.
function cached(load) {
  let value = null,
    at = 0,
    failedAt = 0,
    flight = null;
  return () => {
    if (value && Date.now() - at < cacheMs) return Promise.resolve(value);
    if (Date.now() - failedAt < 60e3) return Promise.resolve(value);
    flight ||= load()
      .then((v) => {
        value = v;
        at = Date.now();
        return v;
      })
      .catch(() => {
        failedAt = Date.now();
        return value;
      })
      .finally(() => (flight = null));
    return flight;
  };
}

module.exports = { cached };
