// Учёт собранной руды: сдача при выходе из штольни и общий итог на поверхности.
// Хранилище: localStorage → sessionStorage → память (на случай запрета storage).
(function () {
  "use strict";

  var KEY = "beshtau_ore_v1";
  var LAST_KEY = "beshtau_ore_last_v1";
  var memory = {};

  function probe(storage) {
    try {
      if (!storage) return false;
      var name = "__beshtau_probe__";
      storage.setItem(name, "1");
      storage.removeItem(name);
      return true;
    } catch (e) {
      return false;
    }
  }

  function pickStorage() {
    try {
      if (probe(window.localStorage)) return window.localStorage;
    } catch (e) {}
    try {
      if (probe(window.sessionStorage)) return window.sessionStorage;
    } catch (e2) {}
    return null;
  }

  var storage = pickStorage();

  function readRaw(key) {
    try {
      if (storage) return storage.getItem(key);
    } catch (e) {}
    return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
  }

  function writeRaw(key, value) {
    memory[key] = value;
    try {
      if (storage) storage.setItem(key, value);
    } catch (e) {}
  }

  function toCount(value) {
    var n = Number(value);
    return isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function read() {
    var data = null;
    try {
      var raw = readRaw(KEY);
      data = raw ? JSON.parse(raw) : null;
    } catch (e) {
      data = null;
    }
    if (!data || typeof data !== "object") data = {};
    var mines = (data.mines && typeof data.mines === "object") ? data.mines : {};
    return { total: toCount(data.total), mines: mines };
  }

  // Прибавляет добычу к общему счёту. Возвращает { added, total }.
  function add(mineId, amount) {
    var added = toCount(amount);
    var data = read();
    if (!added) return { added: 0, total: data.total };

    var id = String(mineId || "unknown");
    data.total += added;
    data.mines[id] = toCount(data.mines[id]) + added;

    writeRaw(KEY, JSON.stringify(data));
    writeRaw(LAST_KEY, JSON.stringify({
      mine: id,
      amount: added,
      total: data.total,
      t: Date.now()
    }));
    return { added: added, total: data.total };
  }

  // Последняя сдача: { mine, amount, total, t } или null.
  function last() {
    try {
      var raw = readRaw(LAST_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (!data || typeof data !== "object") return null;
      return {
        mine: String(data.mine || ""),
        amount: toCount(data.amount),
        total: toCount(data.total),
        t: Number(data.t) || 0
      };
    } catch (e) {
      return null;
    }
  }

  window.OreLedger = {
    add: add,
    last: last,
    mines: function () { return read().mines; },
    total: function () { return read().total; }
  };
})();
