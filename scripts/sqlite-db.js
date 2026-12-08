(function () {
  "use strict";

  const LIB_PATH = './lib';
  const state = {
    sql: null,
    database: null,
    ready: null
  };

  function getDbPath() {
    const version = window.BHAJAN_APP_VERSION ? String(window.BHAJAN_APP_VERSION) : '';
    if (!version) {
      return './db/bhajans.sqlite';
    }
    return `./db/bhajans.sqlite?v=${encodeURIComponent(version)}`;
  }

  function mapRows(rows) {
    if (!rows || !rows.length) {
      return [];
    }

    const first = rows[0];
    return first.values.map((valueRow) => {
      const row = {};
      first.columns.forEach((column, index) => {
        row[column] = valueRow[index];
      });
      return row;
    });
  }

  async function readDatabaseBuffer() {
    const dbPath = getDbPath();

    try {
      const response = await fetch(dbPath, { cache: 'no-store' });
      if (response && response.ok) {
        return await response.arrayBuffer();
      }
    } catch (error) {
      console.warn('SQLite DB network fetch failed; checking cache.', error);
    }

    if ('caches' in window) {
      const cachedResponse = await caches.match(dbPath);
      if (cachedResponse && typeof cachedResponse.arrayBuffer === 'function') {
        return await cachedResponse.arrayBuffer();
      }
    }

    throw new Error(`Unable to load SQLite database from ${dbPath}`);
  }

  async function loadDatabase() {
    if (state.database) {
      return state.database;
    }

    if (state.ready) {
      return state.ready;
    }

    state.ready = (async () => {
      if (window.BHAJAN_APP_VERSION_READY) {
        await window.BHAJAN_APP_VERSION_READY;
      }

      if (!window.initSqlJs) {
        console.warn('sql.js is not loaded; falling back to original file-based loading.');
        return null;
      }

      const SQL = await window.initSqlJs({
        locateFile: (file) => `${LIB_PATH}/${file}`
      });

      const buffer = await readDatabaseBuffer();
      state.sql = SQL;
      state.database = new SQL.Database(new Uint8Array(buffer));
      return state.database;
    })();

    return state.ready;
  }

  async function getAllBhajans() {
    try {
      const db = await loadDatabase();
      if (!db) {
        return [];
      }

      const rows = db.exec(`
        SELECT file_id AS fileId, dir, id, eng, hin, bk, pg, title, content
        FROM bhajans
        ORDER BY dir, CAST(id AS INTEGER), id
      `);
      return mapRows(rows);
    } catch (error) {
      console.warn('SQLite bhajan load failed:', error);
      return [];
    }
  }

  async function getBhajanByFileId(fileId) {
    try {
      const db = await loadDatabase();
      if (!db) {
        return null;
      }

      const rows = db.exec(`
        SELECT file_id AS fileId, dir, id, eng, hin, bk, pg, title, content
        FROM bhajans
        WHERE file_id = ?
      `, [fileId]);
      const mapped = mapRows(rows);
      return mapped[0] || null;
    } catch (error) {
      console.warn('SQLite bhajan lookup failed:', error);
      return null;
    }
  }

  window.bhajanDb = {
    loadDatabase,
    getAllBhajans,
    getBhajanByFileId
  };
}());
