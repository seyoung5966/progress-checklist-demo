
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import path from "path";
import { fileURLToPath } from "url";
import sqlite3 from "sqlite3";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, "public")));

// ---- SQLite setup ----
const dbFile = path.join(__dirname, "data.sqlite");
const exists = fs.existsSync(dbFile);
const db = new sqlite3.Database(dbFile);

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function all(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, function (err, rows) {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function get(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, function (err, row) {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

async function init() {
  if (!exists) {
    const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
    await run(db, "PRAGMA foreign_keys = ON;");
    await new Promise((resolve, reject) => db.exec(schema, (e) => (e ? reject(e) : resolve())));
    console.log("Initialized SQLite database.");
  } else {
    await run(db, "PRAGMA foreign_keys = ON;");
  }
}

await init();

// ---------- CRUD Endpoints ----------

// Projects (single-project friendly, but multi supported)
app.post("/api/projects", async (req, res) => {
  const { name, description, start_date, end_date } = req.body;
  try {
    const r = await run(
      db,
      `INSERT INTO projects(name, description, start_date, end_date) VALUES (?, ?, ?, ?)`,
      [name, description ?? "", start_date ?? null, end_date ?? null]
    );
    res.json({ id: r.lastID });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/projects", async (req, res) => {
  try {
    const rows = await all(db, `SELECT * FROM projects ORDER BY id DESC`);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Tasks
app.post("/api/tasks", async (req, res) => {
  const { project_id, milestone_id, name, status, estimate_hours, assignee, due_date } = req.body;
  try {
    const r = await run(
      db,
      `INSERT INTO tasks(project_id, milestone_id, name, status, estimate_hours, assignee, due_date)
       VALUES (?, ?, ?, COALESCE(?, 'todo'), COALESCE(?, 1), ?, ?)`,
      [project_id, milestone_id ?? null, name, status ?? "todo", estimate_hours ?? 1, assignee ?? null, due_date ?? null]
    );
    res.json({ id: r.lastID });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/tasks", async (req, res) => {
  const { project_id } = req.query;
  try {
    let rows;
    if (project_id) {
      rows = await all(db, `SELECT * FROM tasks WHERE project_id = ? ORDER BY id DESC`, [project_id]);
    } else {
      rows = await all(db, `SELECT * FROM tasks ORDER BY id DESC`);
    }
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.patch("/api/tasks/:id", async (req, res) => {
  const id = req.params.id;
  const fields = ["name","status","estimate_hours","actual_hours","assignee","due_date","milestone_id"];
  const updates = [];
  const params = [];
  fields.forEach(f => {
    if (f in req.body) {
      updates.push(`${f} = ?`);
      params.push(req.body[f]);
    }
  });
  if (!updates.length) return res.json({ ok: true });
  params.push(id);
  try {
    await run(db, `UPDATE tasks SET ${updates.join(", ")} WHERE id = ?`, params);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete("/api/tasks/:id", async (req, res) => {
  const id = req.params.id;
  try {
    await run(db, `DELETE FROM tasks WHERE id = ?`, [id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Checklist
app.post("/api/checklist", async (req, res) => {
  const { task_id, content, is_done } = req.body;
  try {
    const r = await run(
      db,
      `INSERT INTO checklist_items(task_id, content, is_done) VALUES (?, ?, COALESCE(?, 0))`,
      [task_id, content, is_done ? 1 : 0]
    );
    res.json({ id: r.lastID });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/checklist", async (req, res) => {
  const { task_id } = req.query;
  try {
    let rows;
    if (task_id) rows = await all(db, `SELECT * FROM checklist_items WHERE task_id = ? ORDER BY id`, [task_id]);
    else rows = await all(db, `SELECT * FROM checklist_items ORDER BY id`);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.patch("/api/checklist/:id", async (req, res) => {
  const id = req.params.id;
  const fields = ["content","is_done"];
  const updates = [];
  const params = [];
  fields.forEach(f => {
    if (f in req.body) {
      updates.push(`${f} = ?`);
      params.push(f === "is_done" ? (req.body[f] ? 1 : 0) : req.body[f]);
    }
  });
  if (!updates.length) return res.json({ ok: true });
  params.push(id);
  try {
    await run(db, `UPDATE checklist_items SET ${updates.join(", ")} WHERE id = ?`, params);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete("/api/checklist/:id", async (req, res) => {
  const id = req.params.id;
  try {
    await run(db, `DELETE FROM checklist_items WHERE id = ?`, [id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Progress summary
// Formula: progress% = (2 * done_tasks + done_check_items) / (2 * total_tasks + total_check_items) * 100
app.get("/api/summary", async (req, res) => {
  const { project_id } = req.query;
  try {
    const tasks = await all(
      db,
      project_id ? `SELECT * FROM tasks WHERE project_id = ?` : `SELECT * FROM tasks`,
      project_id ? [project_id] : []
    );
    const taskIds = tasks.map(t => t.id);
    let totalTasks = tasks.length;
    let doneTasks = tasks.filter(t => t.status === "done").length;

    let totalCheck = 0, doneCheck = 0;
    if (taskIds.length) {
      const qs = `(${taskIds.map(()=>"?").join(",")})`;
      const checks = await all(db, `SELECT is_done, COUNT(*) as cnt FROM checklist_items WHERE task_id IN ${qs} GROUP BY is_done`, taskIds);
      checks.forEach(row => {
        totalCheck += row.cnt;
        if (row.is_done) doneCheck += row.cnt;
      });
    }

    const denom = 2 * totalTasks + totalCheck;
    const percent = denom === 0 ? 0 : Math.round(((2 * doneTasks + doneCheck) / denom) * 100);

    res.json({ totalTasks, doneTasks, totalCheck, doneCheck, percent });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Serve SPA
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Progress & Checklist server running at http://localhost:${PORT}`);
});
