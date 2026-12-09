/**
 * App baza (korisnici, forum, …): SQLite lokalno ili PostgreSQL (Neon/Supabase) ako je postavljen MOJPUT_DATABASE_URL.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const { Pool } = require("pg");

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function resolveSqliteDataDir() {
  const raw = String(process.env.MOJPUT_DATA_DIR || "").trim();
  if (!raw) return path.join(__dirname, "..", "data");
  return path.isAbsolute(raw) ? raw : path.join(__dirname, "..", raw);
}

function isPostgresUrl(url) {
  if (!url || typeof url !== "string") return false;
  return /^postgres(ql)?:\/\//i.test(url.trim());
}

/** Bez lozinke — samo za logove. */
function pgHostLabel(connectionString) {
  try {
    const u = new URL(connectionString.replace(/^postgresql:/, "postgres:"));
    return `${u.hostname}${u.port ? `:${u.port}` : ""}`;
  } catch {
    return "(nevaljan URL)";
  }
}

/**
 * SSL: ne stavljaј gol sslmode=require u URI — noviji node-pg ga tretira kao verify-full
 * i veza s Render Postgresom puca («Connection terminated unexpectedly»).
 * SSL ide preko Pool { ssl: { rejectUnauthorized: false } }.
 *
 * Internal host (samo dpg-xxx-a) na Docker web servisu često daje ENOTFOUND —
 * ostavi External URL (*.postgres.render.com) kako je u Render dashboardu.
 */
function normalizePgConnectionString(raw) {
  const trimmed = String(raw || "").trim();
  try {
    const u = new URL(trimmed.replace(/^postgresql:/, "postgres:"));
    const host = u.hostname.toLowerCase();

    if (/^db\.[a-z0-9]+\.supabase\.co$/i.test(host)) {
      console.warn(
        "[config] MOJPUT_DATABASE_URL koristi Supabase Direct (%s). Na Renderu to često pada — koristi Session pooler (*.pooler.supabase.com).",
        host,
      );
    }

    if (/^dpg-[a-z0-9]+-a$/i.test(host)) {
      console.warn(
        "[config] Postgres host je kratki Internal (%s) koji se ovdje ne razrješava. U Render Environment stavi External Database URL (…postgres.render.com).",
        host,
      );
    }

    // Makni sslmode iz URI-ja da ne forsira verify-full.
    if (u.searchParams.get("sslmode") !== "disable") {
      u.searchParams.delete("sslmode");
      u.searchParams.delete("uselibpqcompat");
    }
    return u.toString().replace(/^postgres:/, "postgresql:");
  } catch {
    return trimmed;
  }
}

function pgSslOption(connectionString) {
  try {
    const u = new URL(connectionString.replace(/^postgresql:/, "postgres:"));
    if (/localhost$|127\.0\.0\.1$/i.test(u.hostname)) return false;
    if (u.searchParams.get("sslmode") === "disable") return false;
  } catch {
    /* ignore */
  }
  return { rejectUnauthorized: false };
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function migratePgWithRetry(pool, connectionString, attempts = 4) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      await migratePg(pool);
      return;
    } catch (err) {
      lastErr = err;
      const host = pgHostLabel(connectionString);
      console.error(
        `[config] Postgres migrate pokušaj ${i}/${attempts} nije uspio (${host}): ${err?.message || err}`,
      );
      if (i < attempts) await sleep(1500 * i);
    }
  }
  const host = pgHostLabel(connectionString);
  console.error(
    `[config] Postgres nedostupan na ${host}. Render: baza mora biti Available; MOJPUT_DATABASE_URL = External Database URL (…postgres.render.com). Ako External i dalje pada, baza je vjerojatno ugašena — napravi novu (Neon) i zamijeni URL.`,
  );
  throw lastErr;
}

function getChatDayKey() {
  const { fromZonedTime, toZonedTime } = require("date-fns-tz");
  const { addDays, startOfDay } = require("date-fns");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Zagreb",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const d = parts.find((p) => p.type === "day")?.value;
  return `${y}-${m}-${d}`;
}

function toPgSql(sql) {
  let i = 0;
  const text = String(sql).replace(/\?/g, () => `$${++i}`);
  return text
    .replace(/datetime\('now'\)/gi, "CURRENT_TIMESTAMP")
    .replace(/datetime\("now"\)/gi, "CURRENT_TIMESTAMP");
}

const INSERT_RETURNING_TABLES = new Set([
  "users",
  "forum_conversations",
  "forum_messages",
  "forum_likes",
  "forum_reports",
  "career_quiz_results",
  "site_feedback",
  "user_saved_faculties",
  "junior_classes",
  "junior_class_entries",
  "junior_user_state",
  "school_accounts",
  "school_posts",
  "school_post_images",
  "advent_day_attempts",
  "advent_question_answers",
  "advent_answer_reports",
  "advent_private_leagues",
]);

function needsReturningId(sql) {
  const s = String(sql).trim();
  if (!/^\s*INSERT\s+/i.test(s)) return false;
  if (/ON\s+CONFLICT/i.test(s)) return false;
  if (/RETURNING/i.test(s)) return false;
  const m = /INSERT\s+INTO\s+(\w+)/i.exec(s);
  if (!m) return false;
  return INSERT_RETURNING_TABLES.has(m[1].toLowerCase());
}

function isTruthyEnv(v) {
  const s = String(v || "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

function allowsDestructiveUserSql() {
  return isTruthyEnv(process.env.MOJPUT_ALLOW_DESTRUCTIVE_USER_SQL);
}

function normalizeSqlForGuard(sql) {
  return String(sql || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--.*$/gm, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

const PROTECTED_ACCOUNT_TABLES = ["USERS", "ADVENT_PRIZE_DRAW_ENTRIES", "ADVENT_PRIZE_DRAW_WINNERS"];

function assertNoDestructiveUsersSql(sql, source) {
  if (allowsDestructiveUserSql()) return;
  const normalized = normalizeSqlForGuard(sql);
  if (!normalized) return;
  const destructiveUsersSql = PROTECTED_ACCOUNT_TABLES.some(
    (table) =>
      new RegExp(`\\bDELETE\\s+FROM\\s+${table}\\b`).test(normalized) ||
      new RegExp(`\\bTRUNCATE(?:\\s+TABLE)?\\s+${table}\\b`).test(normalized) ||
      new RegExp(`\\bDROP\\s+TABLE(?:\\s+IF\\s+EXISTS)?\\s+${table}\\b`).test(normalized),
  );
  if (!destructiveUsersSql) return;
  throw new Error(
    `[db-guard] Blokiran destruktivan SQL nad korisnicima ili nagradnom igrom (${source}). ` +
      "Ako je namjerno, privremeno postavi MOJPUT_ALLOW_DESTRUCTIVE_USER_SQL=1.",
  );
}

function sqliteTableExists(db, name) {
  const row = db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  return Boolean(row);
}

function migrateSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verify_token TEXT,
      email_verify_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forum_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      creator_user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (creator_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS forum_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES forum_conversations(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS forum_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      message_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, message_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (message_id) REFERENCES forum_messages(id)
    );

    CREATE TABLE IF NOT EXISTS pending_registrations (
      email TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      user_type TEXT DEFAULT 'srednjoskolac',
      verify_token TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      app_base_url TEXT
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      message TEXT NOT NULL,
      page_path TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  const cols = db.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
  if (!cols.includes("email_verified")) db.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes("email_verify_token")) db.exec("ALTER TABLE users ADD COLUMN email_verify_token TEXT");
  if (!cols.includes("email_verify_expires_at")) db.exec("ALTER TABLE users ADD COLUMN email_verify_expires_at TEXT");
  try {
    db.prepare("SELECT 1 FROM forum_likes LIMIT 1").get();
  } catch {
    db.exec(`
      CREATE TABLE forum_likes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        message_id INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(user_id, message_id),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (message_id) REFERENCES forum_messages(id)
      )
    `);
  }

  try {
    db.prepare("SELECT 1 FROM pending_registrations LIMIT 1").get();
  } catch {
    db.exec(`
      CREATE TABLE pending_registrations (
        email TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        user_type TEXT DEFAULT 'srednjoskolac',
        verify_token TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        app_base_url TEXT
      )
    `);
  }

  const pendingCols = db.prepare("PRAGMA table_info(pending_registrations)").all().map((c) => c.name);
  if (pendingCols.length && !pendingCols.includes("app_base_url")) {
    db.exec("ALTER TABLE pending_registrations ADD COLUMN app_base_url TEXT");
  }
  if (pendingCols.length && !pendingCols.includes("verify_code_hash")) {
    db.exec("ALTER TABLE pending_registrations ADD COLUMN verify_code_hash TEXT");
  }
  if (pendingCols.length && !pendingCols.includes("user_type")) {
    db.exec("ALTER TABLE pending_registrations ADD COLUMN user_type TEXT DEFAULT 'srednjoskolac'");
  }

  try {
    db.prepare("SELECT 1 FROM app_meta LIMIT 1").get();
  } catch {
    db.exec(`CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  }

  try {
    db.prepare("SELECT 1 FROM career_quiz_results LIMIT 1").get();
  } catch {
    db.exec(`
      CREATE TABLE career_quiz_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        payload TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
  }

  try {
    db.prepare("SELECT 1 FROM advent_day_attempts LIMIT 1").get();
  } catch {
    db.exec(`
      CREATE TABLE advent_day_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        day_key TEXT NOT NULL,
        total_score INTEGER NOT NULL DEFAULT 0,
        questions_answered INTEGER NOT NULL DEFAULT 0,
        questions_correct INTEGER NOT NULL DEFAULT 0,
        total_duration_ms INTEGER NOT NULL DEFAULT 0,
        started_at TEXT NOT NULL,
        submitted_at TEXT,
        completed INTEGER NOT NULL DEFAULT 0,
        UNIQUE(user_id, day_key),
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
      CREATE INDEX idx_advent_day_attempts_day_key ON advent_day_attempts(day_key);
      CREATE INDEX idx_advent_day_attempts_user_score ON advent_day_attempts(user_id, total_score);
      CREATE INDEX idx_advent_day_attempts_completed ON advent_day_attempts(completed, day_key);
    `);
  }
  try {
    db.exec(
      "CREATE INDEX IF NOT EXISTS idx_advent_day_attempts_done ON advent_day_attempts(day_key, total_score) WHERE completed",
    );
  } catch {
    /* stari SQLite bez djelomičnog indeksa i dalje ima day_key indeks */
  }

  try {
    db.prepare("SELECT 1 FROM advent_question_answers LIMIT 1").get();
  } catch {
    db.exec(`
      CREATE TABLE advent_question_answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        attempt_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        day_key TEXT NOT NULL,
        question_index INTEGER NOT NULL,
        selected_answer TEXT NOT NULL,
        is_correct INTEGER NOT NULL,
        score INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        answered_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(attempt_id, question_index),
        FOREIGN KEY (attempt_id) REFERENCES advent_day_attempts(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
      CREATE INDEX idx_advent_question_answers_attempt ON advent_question_answers(attempt_id);
      CREATE INDEX idx_advent_question_answers_user_day ON advent_question_answers(user_id, day_key);
    `);
  }

  if (!sqliteTableExists(db, "advent_question_opens")) {
    db.exec(`
      CREATE TABLE advent_question_opens (
        attempt_id INTEGER NOT NULL,
        question_index INTEGER NOT NULL,
        opened_at TEXT NOT NULL,
        PRIMARY KEY (attempt_id, question_index),
        FOREIGN KEY (attempt_id) REFERENCES advent_day_attempts(id) ON DELETE CASCADE
      );
    `);
  }

  if (!sqliteTableExists(db, "advent_day_packages")) {
    db.exec(`
      CREATE TABLE advent_day_packages (
        day_key TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  migrateAdventReferralSqlite(db);
  migrateAdventPrizeDrawSqlite(db);
  migrateAdventAnswerReportsSqlite(db);
  migrateAdventStartRemindersSqlite(db);
  migrateAdventLaunchMailsSqlite(db);
  migrateAdventPrivateLeaguesSqlite(db);

  const userCols = db.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
  if (!userCols.includes("user_type")) {
    db.exec("ALTER TABLE users ADD COLUMN user_type TEXT DEFAULT 'srednjoskolac'");
  }
  if (!userCols.includes("last_login_at")) {
    db.exec("ALTER TABLE users ADD COLUMN last_login_at TEXT");
  }
  if (!userCols.includes("password_reset_token_hash")) {
    db.exec("ALTER TABLE users ADD COLUMN password_reset_token_hash TEXT");
  }
  if (!userCols.includes("password_reset_expires_at")) {
    db.exec("ALTER TABLE users ADD COLUMN password_reset_expires_at TEXT");
  }
  if (!userCols.includes("google_sub")) {
    db.exec("ALTER TABLE users ADD COLUMN google_sub TEXT");
  }
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL",
  );

  const forumMsgCols = db.prepare("PRAGMA table_info(forum_messages)").all().map((c) => c.name);
  if (!forumMsgCols.includes("reply_to_id")) {
    db.exec("ALTER TABLE forum_messages ADD COLUMN reply_to_id INTEGER REFERENCES forum_messages(id)");
  }
  if (!forumMsgCols.includes("deleted_by_user_at")) {
    db.exec("ALTER TABLE forum_messages ADD COLUMN deleted_by_user_at TEXT");
  }
  if (!forumMsgCols.includes("hidden_at")) {
    db.exec("ALTER TABLE forum_messages ADD COLUMN hidden_at TEXT");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS forum_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL,
      reporter_user_id INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT 'ostalo',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(message_id, reporter_user_id),
      FOREIGN KEY (message_id) REFERENCES forum_messages(id),
      FOREIGN KEY (reporter_user_id) REFERENCES users(id)
    )
  `);

  const forumConvCols = db.prepare("PRAGMA table_info(forum_conversations)").all().map((c) => c.name);
  if (!forumConvCols.includes("audience")) {
    db.exec("ALTER TABLE forum_conversations ADD COLUMN audience TEXT NOT NULL DEFAULT 'senior'");
  }
  if (!forumConvCols.includes("category")) {
    db.exec("ALTER TABLE forum_conversations ADD COLUMN category TEXT NOT NULL DEFAULT 'opce'");
  }

  if (!sqliteTableExists(db, "user_saved_faculties")) {
    db.exec(`
      CREATE TABLE user_saved_faculties (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        faculty_id TEXT NOT NULL,
        label TEXT NOT NULL,
        city TEXT,
        excerpt TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(user_id, faculty_id)
      )
    `);
  }

  if (!sqliteTableExists(db, "parent_conversation_notes")) {
    db.exec(`
      CREATE TABLE parent_conversation_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        date_iso TEXT NOT NULL,
        teme TEXT NOT NULL DEFAULT '',
        dijete_kaze TEXT NOT NULL DEFAULT '',
        sljedeci_korak TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
  }

  if (!sqliteTableExists(db, "chatbot_daily_usage")) {
    db.exec(`
      CREATE TABLE chatbot_daily_usage (
        user_id INTEGER NOT NULL,
        day TEXT NOT NULL,
        message_count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, day),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
  }

  if (!sqliteTableExists(db, "junior_classes")) {
    db.exec(`
      CREATE TABLE junior_classes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL UNIQUE,
        label TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE junior_class_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        client_key TEXT NOT NULL,
        alias TEXT,
        program_id INTEGER NOT NULL,
        program_name TEXT NOT NULL,
        pathway TEXT,
        city TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(class_id, client_key),
        FOREIGN KEY (class_id) REFERENCES junior_classes(id)
      )
    `);
  }

  if (!sqliteTableExists(db, "junior_user_state")) {
    db.exec(`
      CREATE TABLE junior_user_state (
        user_id INTEGER PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
  }

  const migrated = db.prepare("SELECT 1 FROM app_meta WHERE key = 'pending_registration_flow_v1'").get();
  if (!migrated) {
    db.prepare("INSERT INTO app_meta (key, value) VALUES ('pending_registration_flow_v1', '1')").run();
    console.log("[migrate] pending_registration_flow_v1 označen bez brisanja korisnika.");
  }

  const otpMigrated = db.prepare("SELECT 1 FROM app_meta WHERE key = 'email_verify_otp_v1'").get();
  if (!otpMigrated) {
    db.prepare("INSERT INTO app_meta (key, value) VALUES ('email_verify_otp_v1', '1')").run();
    console.log("[migrate] email_verify_otp_v1 označen bez brisanja korisnika.");
  }

  migrateSchoolCmsSqlite(db);
}

function migrateSchoolCmsSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS school_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      high_school_id TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 1,
      about_text TEXT,
      logo_url TEXT,
      cover_url TEXT,
      extra_website TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS school_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_account_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      slug TEXT NOT NULL,
      category TEXT,
      link_url TEXT,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      published_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (school_account_id) REFERENCES school_accounts(id)
    );

    CREATE TABLE IF NOT EXISTS school_post_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      url TEXT NOT NULL,
      alt TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (post_id) REFERENCES school_posts(id)
    );

    CREATE INDEX IF NOT EXISTS idx_school_accounts_slug ON school_accounts(slug);
    CREATE INDEX IF NOT EXISTS idx_school_accounts_user ON school_accounts(user_id);
    CREATE INDEX IF NOT EXISTS idx_school_accounts_school ON school_accounts(high_school_id);
    CREATE INDEX IF NOT EXISTS idx_school_posts_school ON school_posts(school_account_id);
    CREATE INDEX IF NOT EXISTS idx_school_posts_status ON school_posts(status);
    CREATE INDEX IF NOT EXISTS idx_school_posts_published ON school_posts(published_at);
    CREATE INDEX IF NOT EXISTS idx_school_posts_slug ON school_posts(school_account_id, slug);
    CREATE INDEX IF NOT EXISTS idx_school_post_images_post ON school_post_images(post_id);

    CREATE TABLE IF NOT EXISTS school_admin_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_account_id INTEGER NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (school_account_id) REFERENCES school_accounts(id)
    );
    CREATE INDEX IF NOT EXISTS idx_school_admin_messages_school ON school_admin_messages(school_account_id);
  `);
  const cols = db.prepare("PRAGMA table_info(school_accounts)").all().map((c) => c.name);
  const add = (name, ddl) => {
    if (!cols.includes(name)) db.exec(`ALTER TABLE school_accounts ADD COLUMN ${name} ${ddl}`);
  };
  add("contact_principal", "TEXT");
  add("contact_email", "TEXT");
  add("contact_phone", "TEXT");
  add("contact_address", "TEXT");
  add("programs_confirmed_at", "TEXT");
}

async function migratePg(pool) {
  const run = async (sql) => {
    await pool.query(sql);
  };

  const ddl = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verify_token TEXT,
      email_verify_expires_at TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      user_type TEXT DEFAULT 'srednjoskolac',
      last_login_at TEXT,
      password_reset_token_hash TEXT,
      password_reset_expires_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS forum_conversations (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      creator_user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS forum_messages (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES forum_conversations(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      text TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reply_to_id INTEGER REFERENCES forum_messages(id),
      deleted_by_user_at TIMESTAMPTZ
    )`,
    `CREATE TABLE IF NOT EXISTS forum_likes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      message_id INTEGER NOT NULL REFERENCES forum_messages(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, message_id)
    )`,
    `CREATE TABLE IF NOT EXISTS pending_registrations (
      email TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      user_type TEXT DEFAULT 'srednjoskolac',
      verify_token TEXT NOT NULL UNIQUE,
      verify_code_hash TEXT,
      expires_at TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      app_base_url TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS site_feedback (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      message TEXT NOT NULL,
      page_path TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS career_quiz_results (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      payload TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS user_saved_faculties (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      faculty_id TEXT NOT NULL,
      label TEXT NOT NULL,
      city TEXT,
      excerpt TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, faculty_id)
    )`,
    `CREATE TABLE IF NOT EXISTS parent_conversation_notes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      date_iso TEXT NOT NULL,
      teme TEXT NOT NULL DEFAULT '',
      dijete_kaze TEXT NOT NULL DEFAULT '',
      sljedeci_korak TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS chatbot_daily_usage (
      user_id INTEGER NOT NULL REFERENCES users(id),
      day TEXT NOT NULL,
      message_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day)
    )`,
    `CREATE TABLE IF NOT EXISTS junior_classes (
      id SERIAL PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      label TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS junior_class_entries (
      id SERIAL PRIMARY KEY,
      class_id INTEGER NOT NULL REFERENCES junior_classes(id),
      client_key TEXT NOT NULL,
      alias TEXT,
      program_id INTEGER NOT NULL,
      program_name TEXT NOT NULL,
      pathway TEXT,
      city TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(class_id, client_key)
    )`,
    `CREATE TABLE IF NOT EXISTS junior_user_state (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      payload TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS school_accounts (
      id SERIAL PRIMARY KEY,
      high_school_id TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
      slug TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 1,
      about_text TEXT,
      logo_url TEXT,
      cover_url TEXT,
      extra_website TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS school_posts (
      id SERIAL PRIMARY KEY,
      school_account_id INTEGER NOT NULL REFERENCES school_accounts(id),
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      slug TEXT NOT NULL,
      category TEXT,
      link_url TEXT,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      published_at TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS school_post_images (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES school_posts(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      alt TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  ];
  for (const sql of ddl) await run(sql);
  await run("CREATE INDEX IF NOT EXISTS idx_school_accounts_slug ON school_accounts(slug)");
  await run("CREATE INDEX IF NOT EXISTS idx_school_accounts_user ON school_accounts(user_id)");
  await run("CREATE INDEX IF NOT EXISTS idx_school_accounts_school ON school_accounts(high_school_id)");
  await run("CREATE INDEX IF NOT EXISTS idx_school_posts_school ON school_posts(school_account_id)");
  await run("CREATE INDEX IF NOT EXISTS idx_school_posts_status ON school_posts(status)");
  await run("CREATE INDEX IF NOT EXISTS idx_school_posts_published ON school_posts(published_at)");
  await run("CREATE INDEX IF NOT EXISTS idx_school_post_images_post ON school_post_images(post_id)");
  await run(`CREATE TABLE IF NOT EXISTS school_admin_messages (
      id SERIAL PRIMARY KEY,
      school_account_id INTEGER NOT NULL REFERENCES school_accounts(id),
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  await run("CREATE INDEX IF NOT EXISTS idx_school_admin_messages_school ON school_admin_messages(school_account_id)");
  await run("ALTER TABLE school_accounts ADD COLUMN IF NOT EXISTS contact_principal TEXT");
  await run("ALTER TABLE school_accounts ADD COLUMN IF NOT EXISTS contact_email TEXT");
  await run("ALTER TABLE school_accounts ADD COLUMN IF NOT EXISTS contact_phone TEXT");
  await run("ALTER TABLE school_accounts ADD COLUMN IF NOT EXISTS contact_address TEXT");
  await run("ALTER TABLE school_accounts ADD COLUMN IF NOT EXISTS programs_confirmed_at TEXT");
  await run("ALTER TABLE users ADD COLUMN IF NOT EXISTS user_type TEXT DEFAULT 'srednjoskolac'");
  await run("ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT");
  await run(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL",
  );
  await run("ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS user_type TEXT DEFAULT 'srednjoskolac'");
  await run(
    "ALTER TABLE forum_conversations ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'senior'",
  );
  await run(
    "ALTER TABLE forum_conversations ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'opce'",
  );
  await run("ALTER TABLE forum_messages ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ");
  await run(`CREATE TABLE IF NOT EXISTS forum_reports (
      id SERIAL PRIMARY KEY,
      message_id INTEGER NOT NULL REFERENCES forum_messages(id),
      reporter_user_id INTEGER NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL DEFAULT 'ostalo',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(message_id, reporter_user_id)
    )`);
  await run(`CREATE TABLE IF NOT EXISTS advent_day_attempts (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      day_key TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      questions_answered INTEGER NOT NULL DEFAULT 0,
      questions_correct INTEGER NOT NULL DEFAULT 0,
      total_duration_ms INTEGER NOT NULL DEFAULT 0,
      started_at TIMESTAMPTZ NOT NULL,
      submitted_at TIMESTAMPTZ,
      completed BOOLEAN NOT NULL DEFAULT FALSE,
      UNIQUE(user_id, day_key)
    )`);
  await run("CREATE INDEX IF NOT EXISTS idx_advent_day_attempts_day_key ON advent_day_attempts(day_key)");
  await run("CREATE INDEX IF NOT EXISTS idx_advent_day_attempts_user_score ON advent_day_attempts(user_id, total_score)");
  await run("CREATE INDEX IF NOT EXISTS idx_advent_day_attempts_completed ON advent_day_attempts(completed, day_key)");
  await run(
    "CREATE INDEX IF NOT EXISTS idx_advent_day_attempts_done ON advent_day_attempts(day_key, total_score) WHERE completed",
  );

  await run(`CREATE TABLE IF NOT EXISTS advent_question_answers (
      id SERIAL PRIMARY KEY,
      attempt_id INTEGER NOT NULL REFERENCES advent_day_attempts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      day_key TEXT NOT NULL,
      question_index INTEGER NOT NULL,
      selected_answer TEXT NOT NULL,
      is_correct BOOLEAN NOT NULL,
      score INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      answered_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(attempt_id, question_index)
    )`);
  await run("CREATE INDEX IF NOT EXISTS idx_advent_question_answers_attempt ON advent_question_answers(attempt_id)");
  await run("CREATE INDEX IF NOT EXISTS idx_advent_question_answers_user_day ON advent_question_answers(user_id, day_key)");
  await run(`CREATE TABLE IF NOT EXISTS advent_question_opens (
      attempt_id INTEGER NOT NULL REFERENCES advent_day_attempts(id) ON DELETE CASCADE,
      question_index INTEGER NOT NULL,
      opened_at TIMESTAMPTZ NOT NULL,
      PRIMARY KEY (attempt_id, question_index)
    )`);
  await run(`CREATE TABLE IF NOT EXISTS advent_day_packages (
      day_key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL
    )`);

  await migrateAdventReferralPg(run);
  await migrateAdventPrizeDrawPg(run);
  await migrateAdventAnswerReportsPg(run);
  await migrateAdventStartRemindersPg(run);
  await migrateAdventLaunchMailsPg(run);
  await migrateAdventPrivateLeaguesPg(run);

  let migrated;
  try {
    migrated = (await pool.query("SELECT 1 FROM app_meta WHERE key = 'pending_registration_flow_v1'")).rows[0];
  } catch {
    migrated = null;
  }
  if (!migrated) {
    await run("INSERT INTO app_meta (key, value) VALUES ('pending_registration_flow_v1', '1')");
    console.log("[migrate:pg] pending_registration_flow_v1 označen bez brisanja korisnika.");
  }

  let otpMigrated;
  try {
    otpMigrated = (await pool.query("SELECT 1 FROM app_meta WHERE key = 'email_verify_otp_v1'")).rows[0];
  } catch {
    otpMigrated = null;
  }
  if (!otpMigrated) {
    await run("INSERT INTO app_meta (key, value) VALUES ('email_verify_otp_v1', '1')");
    console.log("[migrate:pg] email_verify_otp_v1 označen bez brisanja korisnika.");
  }
}

function wrapPrepare(driver) {
  return {
    ...driver,
    prepare(sql) {
      return {
        get: (...params) => driver.get(sql, ...params),
        all: (...params) => driver.all(sql, ...params),
        run: (...params) => driver.run(sql, ...params),
      };
    },
  };
}

function createSqliteDriver(dbPath) {
  ensureDir(path.dirname(dbPath));
  const raw = new Database(dbPath);
  raw.pragma("journal_mode = WAL");
  raw.pragma("foreign_keys = ON");

  const driver = {
    isPostgres: false,
    pool: null,
    _sqlite: raw,
    async migrate() {
      migrateSqlite(raw);
    },
    async get(sql, ...params) {
      return raw.prepare(sql).get(...params);
    },
    async all(sql, ...params) {
      return raw.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      assertNoDestructiveUsersSql(sql, "sqlite.run");
      const info = raw.prepare(sql).run(...params);
      return { lastInsertRowid: Number(info.lastInsertRowid) || 0, changes: info.changes };
    },
    async exec(sql) {
      assertNoDestructiveUsersSql(sql, "sqlite.exec");
      raw.exec(sql);
    },
    async getChatUsageToday(userId) {
      const day = getChatDayKey();
      const row = raw.prepare("SELECT message_count FROM chatbot_daily_usage WHERE user_id = ? AND day = ?").get(userId, day);
      return row ? row.message_count : 0;
    },
    async reserveChatSlot(userId, limit) {
      const day = getChatDayKey();
      const txn = raw.transaction(() => {
        const row = raw.prepare("SELECT message_count FROM chatbot_daily_usage WHERE user_id = ? AND day = ?").get(userId, day);
        const used = row ? row.message_count : 0;
        if (used >= limit) return false;
        raw
          .prepare(
            `INSERT INTO chatbot_daily_usage (user_id, day, message_count) VALUES (?, ?, 1)
             ON CONFLICT(user_id, day) DO UPDATE SET message_count = message_count + 1`,
          )
          .run(userId, day);
        return true;
      });
      return txn();
    },
    async refundChatSlot(userId) {
      const day = getChatDayKey();
      raw
        .prepare(
          "UPDATE chatbot_daily_usage SET message_count = message_count - 1 WHERE user_id = ? AND day = ? AND message_count > 0",
        )
        .run(userId, day);
    },
  };

  return wrapPrepare(driver);
}

function createPgDriver(connectionString) {
  const normalized = normalizePgConnectionString(connectionString);
  const ssl = pgSslOption(normalized);
  console.log("[config] Postgres host:", pgHostLabel(normalized));

  /** Eksplicitni host/user/ssl — izbjegava da pg-connection-string forsira verify-full. */
  let poolConfig = {
    connectionString: normalized,
    max: 10,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
    ...(ssl ? { ssl } : {}),
  };
  try {
    const u = new URL(normalized.replace(/^postgresql:/, "postgres:"));
    const database = decodeURIComponent((u.pathname || "/").replace(/^\//, "") || "postgres");
    poolConfig = {
      host: u.hostname,
      port: u.port ? Number(u.port) : 5432,
      user: decodeURIComponent(u.username || ""),
      password: decodeURIComponent(u.password || ""),
      database,
      max: 10,
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
      ...(ssl ? { ssl } : {}),
    };
  } catch {
    /* ostavi connectionString fallback */
  }

  const pool = new Pool(poolConfig);

  // Drži Neon budnim dok Render Starter proces živi (Free Neon scale-to-zero = 5 min).
  // Interval < 5 min; default 90 s da ne spamamo CU, a baza ne stigne zaspati.
  const pgKeepAliveMs = Math.max(30_000, Number(process.env.MOJPUT_PG_KEEPALIVE_MS) || 90_000);
  let pgKeepAliveFails = 0;
  const pingPg = () => {
    pool
      .query("SELECT 1")
      .then(() => {
        if (pgKeepAliveFails > 0) {
          console.log("[config] Postgres keepalive opet OK nakon", pgKeepAliveFails, "failova");
        }
        pgKeepAliveFails = 0;
      })
      .catch((err) => {
        pgKeepAliveFails += 1;
        if (pgKeepAliveFails === 1 || pgKeepAliveFails % 5 === 0) {
          console.warn("[config] Postgres keepalive fail:", err?.message || err);
        }
      });
  };
  pingPg();
  const pgKeepAlive = setInterval(pingPg, pgKeepAliveMs);
  if (typeof pgKeepAlive.unref === "function") pgKeepAlive.unref();
  console.log(`[config] Postgres keepalive svakih ${Math.round(pgKeepAliveMs / 1000)}s`);

  const driver = {
    isPostgres: true,
    pool,
    async migrate() {
      await migratePgWithRetry(pool, normalized);
    },
    async get(sql, ...params) {
      const text = toPgSql(sql);
      const r = await pool.query(text, params);
      return r.rows[0] ?? null;
    },
    async all(sql, ...params) {
      const text = toPgSql(sql);
      const r = await pool.query(text, params);
      return r.rows;
    },
    async run(sql, ...params) {
      assertNoDestructiveUsersSql(sql, "postgres.run");
      let text = toPgSql(sql);
      if (needsReturningId(sql)) {
        text = `${text.trim()} RETURNING id`;
      }
      const r = await pool.query(text, params);
      const id = r.rows[0]?.id;
      return {
        lastInsertRowid: id != null ? Number(id) : 0,
        changes: r.rowCount ?? 0,
      };
    },
    async exec(sql) {
      assertNoDestructiveUsersSql(sql, "postgres.exec");
      await pool.query(toPgSql(sql));
    },
    async getChatUsageToday(userId) {
      const day = getChatDayKey();
      const r = await pool.query(
        toPgSql("SELECT message_count FROM chatbot_daily_usage WHERE user_id = ? AND day = ?"),
        [userId, day],
      );
      const row = r.rows[0];
      return row ? Number(row.message_count) : 0;
    },
    async reserveChatSlot(userId, limit) {
      const day = getChatDayKey();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const cur = await client.query(
          toPgSql("SELECT message_count FROM chatbot_daily_usage WHERE user_id = ? AND day = ? FOR UPDATE"),
          [userId, day],
        );
        const used = cur.rows[0] ? Number(cur.rows[0].message_count) : 0;
        if (used >= limit) {
          await client.query("ROLLBACK");
          return false;
        }
        await client.query(
          toPgSql(`INSERT INTO chatbot_daily_usage (user_id, day, message_count) VALUES (?, ?, 1)
            ON CONFLICT (user_id, day) DO UPDATE SET message_count = chatbot_daily_usage.message_count + 1`),
          [userId, day],
        );
        await client.query("COMMIT");
        return true;
      } catch (e) {
        try {
          await client.query("ROLLBACK");
        } catch {
          /* ignore */
        }
        throw e;
      } finally {
        client.release();
      }
    },
    async refundChatSlot(userId) {
      const day = getChatDayKey();
      await pool.query(
        toPgSql(
          "UPDATE chatbot_daily_usage SET message_count = message_count - 1 WHERE user_id = ? AND day = ? AND message_count > 0",
        ),
        [userId, day],
      );
    },
    async withTransaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const tx = {
          prepare(sql) {
            return {
              get: async (...params) => {
                const r = await client.query(toPgSql(sql), params);
                return r.rows[0] ?? null;
              },
              all: async (...params) => {
                const r = await client.query(toPgSql(sql), params);
                return r.rows;
              },
              run: async (...params) => {
                assertNoDestructiveUsersSql(sql, "postgres.tx.run");
                let text = toPgSql(sql);
                if (needsReturningId(sql)) text = `${text.trim()} RETURNING id`;
                const r = await client.query(text, params);
                const id = r.rows[0]?.id;
                return {
                  lastInsertRowid: id != null ? Number(id) : 0,
                  changes: r.rowCount ?? 0,
                };
              },
            };
          },
        };
        const out = await fn(tx);
        await client.query("COMMIT");
        return out;
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          /* ignore */
        }
        throw err;
      } finally {
        client.release();
      }
    },
  };

  return wrapPrepare(driver);
}

async function createAppDb() {
  const pgUrl = String(process.env.MOJPUT_DATABASE_URL || "").trim();
  if (isPostgresUrl(pgUrl)) {
    console.log("[config] App DB: PostgreSQL (MOJPUT_DATABASE_URL)");
    return createPgDriver(pgUrl);
  }
  const dataDir = resolveSqliteDataDir();
  ensureDir(dataDir);
  const dbPath = path.join(dataDir, "mojput.db");
  console.log("[config] App DB: SQLite", dbPath);
  return createSqliteDriver(dbPath);
}

async function seedForum(db) {
  const row = await db.prepare("SELECT COUNT(*) as c FROM forum_conversations").get();
  const count = Number(row?.c ?? 0);
  if (count > 0) return;

  const anyUser = await db.prepare("SELECT id FROM users ORDER BY id ASC LIMIT 1").get();
  if (!anyUser) return;

  await db.prepare("INSERT INTO forum_conversations (title, description, creator_user_id) VALUES (?, ?, ?)").run(
    "Najbolji fakulteti za informatiku",
    "Diskusija o fakultetima sa najboljim IT programima",
    anyUser.id,
  );
  await db.prepare("INSERT INTO forum_conversations (title, description, creator_user_id) VALUES (?, ?, ?)").run(
    "Iskustva sa maturom",
    "Savjeti i trikovi za maturu",
    anyUser.id,
  );
}

function migrateAdventReferralSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS advent_referral_codes (
      user_id INTEGER PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS advent_referral_visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referral_code TEXT NOT NULL,
      referrer_user_id INTEGER NOT NULL,
      visitor_hash TEXT NOT NULL,
      landing_path TEXT NOT NULL DEFAULT '/adventska-liga',
      day_key TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (referrer_user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_advent_ref_visits_code ON advent_referral_visits(referral_code);
    CREATE INDEX IF NOT EXISTS idx_advent_ref_visits_day ON advent_referral_visits(day_key, visitor_hash);
    CREATE TABLE IF NOT EXISTS advent_referral_signups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referral_code TEXT NOT NULL,
      referrer_user_id INTEGER NOT NULL,
      referred_user_id INTEGER NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (referrer_user_id) REFERENCES users(id),
      FOREIGN KEY (referred_user_id) REFERENCES users(id)
    );
  `);
}

function migrateAdventPrizeDrawSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS advent_prize_draw_entries (
      user_id INTEGER PRIMARY KEY,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS advent_prize_draw_winners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      picked_at TEXT NOT NULL DEFAULT (datetime('now')),
      picked_by_admin_id INTEGER,
      random_seed TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_advent_draw_winners_at ON advent_prize_draw_winners(picked_at);
  `);
}

function migrateAdventStartRemindersSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS advent_start_reminders (
      user_id INTEGER PRIMARY KEY,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sent_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

async function migrateAdventStartRemindersPg(run) {
  await run(`CREATE TABLE IF NOT EXISTS advent_start_reminders (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    sent_at TIMESTAMPTZ
  )`);
}

function migrateAdventLaunchMailsSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS advent_launch_mails (
      user_id INTEGER PRIMARY KEY,
      email TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

async function migrateAdventLaunchMailsPg(run) {
  await run(`CREATE TABLE IF NOT EXISTS advent_launch_mails (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    sent_at TEXT NOT NULL
  )`);
}

function migrateAdventPrivateLeaguesSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS advent_private_leagues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      owner_user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_advent_private_leagues_owner ON advent_private_leagues(owner_user_id, created_at);

    CREATE TABLE IF NOT EXISTS advent_private_league_members (
      league_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (league_id, user_id),
      FOREIGN KEY (league_id) REFERENCES advent_private_leagues(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_advent_private_league_members_user ON advent_private_league_members(user_id, joined_at);
  `);

  let pending = 0;
  try {
    const row = db
      .prepare(
        `
        SELECT COUNT(*) AS c
        FROM advent_private_leagues l
        WHERE NOT EXISTS (
          SELECT 1 FROM advent_private_league_members m
          WHERE m.league_id = l.id AND m.user_id = l.owner_user_id
        )
      `,
      )
      .get();
    pending = Number(row?.c) || 0;
  } catch (err) {
    if (err?.code !== "SQLITE_CORRUPT") throw err;
    console.warn("[migrate:sqlite] preskačem nadopunu članova privatnih liga:", err.message);
    return;
  }
  if (!pending) return;

  db.exec(`
    INSERT INTO advent_private_league_members (league_id, user_id, joined_at)
      SELECT id, owner_user_id, created_at FROM advent_private_leagues WHERE 1 = 1
      ON CONFLICT DO NOTHING
  `);
}

async function migrateAdventPrivateLeaguesPg(run) {
  await run(`CREATE TABLE IF NOT EXISTS advent_private_leagues (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL
  )`);
  await run(
    "CREATE INDEX IF NOT EXISTS idx_advent_private_leagues_owner ON advent_private_leagues(owner_user_id, created_at)",
  );
  await run(`CREATE TABLE IF NOT EXISTS advent_private_league_members (
    league_id INTEGER NOT NULL REFERENCES advent_private_leagues(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (league_id, user_id)
  )`);
  await run(
    "CREATE INDEX IF NOT EXISTS idx_advent_private_league_members_user ON advent_private_league_members(user_id, joined_at)",
  );
  await run(`INSERT INTO advent_private_league_members (league_id, user_id, joined_at)
    SELECT id, owner_user_id, created_at FROM advent_private_leagues WHERE 1 = 1
    ON CONFLICT DO NOTHING`);
}

function migrateAdventAnswerReportsSqlite(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS advent_answer_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      answer_id INTEGER NOT NULL UNIQUE,
      attempt_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      question_index INTEGER NOT NULL,
      selected_answer TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      FOREIGN KEY (answer_id) REFERENCES advent_question_answers(id) ON DELETE CASCADE,
      FOREIGN KEY (attempt_id) REFERENCES advent_day_attempts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_advent_answer_reports_status ON advent_answer_reports(status, created_at);
  `);
}

async function migrateAdventAnswerReportsPg(run) {
  await run(`CREATE TABLE IF NOT EXISTS advent_answer_reports (
    id SERIAL PRIMARY KEY,
    answer_id INTEGER NOT NULL UNIQUE REFERENCES advent_question_answers(id) ON DELETE CASCADE,
    attempt_id INTEGER NOT NULL REFERENCES advent_day_attempts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    day_key TEXT NOT NULL,
    question_index INTEGER NOT NULL,
    selected_answer TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMPTZ
  )`);
  await run("CREATE INDEX IF NOT EXISTS idx_advent_answer_reports_status ON advent_answer_reports(status, created_at)");
}

async function migrateAdventPrizeDrawPg(run) {
  await run(`CREATE TABLE IF NOT EXISTS advent_prize_draw_entries (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS advent_prize_draw_winners (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    picked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    picked_by_admin_id INTEGER REFERENCES users(id),
    random_seed TEXT
  )`);
  await run("CREATE INDEX IF NOT EXISTS idx_advent_draw_winners_at ON advent_prize_draw_winners(picked_at)");
}

async function migrateAdventReferralPg(run) {
  await run(`CREATE TABLE IF NOT EXISTS advent_referral_codes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    code TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`CREATE TABLE IF NOT EXISTS advent_referral_visits (
    id SERIAL PRIMARY KEY,
    referral_code TEXT NOT NULL,
    referrer_user_id INTEGER NOT NULL REFERENCES users(id),
    visitor_hash TEXT NOT NULL,
    landing_path TEXT NOT NULL DEFAULT '/adventska-liga',
    day_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await run("CREATE INDEX IF NOT EXISTS idx_advent_ref_visits_code ON advent_referral_visits(referral_code)");
  await run("CREATE INDEX IF NOT EXISTS idx_advent_ref_visits_day ON advent_referral_visits(day_key, visitor_hash)");
  await run(`CREATE TABLE IF NOT EXISTS advent_referral_signups (
    id SERIAL PRIMARY KEY,
    referral_code TEXT NOT NULL,
    referrer_user_id INTEGER NOT NULL REFERENCES users(id),
    referred_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
}

async function finalizePendingRegistration(db, pending) {
  const already = await db.prepare("SELECT id FROM users WHERE email = ?").get(pending.email);
  if (already) {
    await db.prepare("DELETE FROM pending_registrations WHERE email = ?").run(pending.email);
    return { alreadyUser: true };
  }
  await db
    .prepare(
      "INSERT INTO users (username, email, password_hash, user_type, email_verified, email_verify_token, email_verify_expires_at) VALUES (?, ?, ?, ?, 1, NULL, NULL)",
    )
    .run(pending.username, pending.email, pending.password_hash, pending.user_type || "srednjoskolac");
  await db.prepare("DELETE FROM pending_registrations WHERE email = ?").run(pending.email);
  await seedForum(db);
  return { alreadyUser: false };
}

module.exports = {
  createAppDb,
  seedForum,
  finalizePendingRegistration,
  getChatDayKey,
  resolveSqliteDataDir,
};
