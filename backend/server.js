const express = require('express');
const cors = require('cors');
require('dotenv').config();
const db = require('./db');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// A simple test route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running!' });
});

const PORT = process.env.PORT || 5000;
app.get('/test-db', async (req, res) => {
  try {
    const [rows] = await db.query('SHOW TABLES');
    res.json({
      message: 'MySQL is connected!',
      tables: rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// --- USERS ROUTES ---

// 1. Create a new user (POST /api/users)
app.post('/api/users', async (req, res) => {
  const { name, email } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: 'Name and email are required' });
  }

  try {
    const [result] = await db.query(
      'INSERT INTO users (name, email) VALUES (?, ?)',
      [name, email]
    );
    res.status(201).json({
      id: result.insertId,
      name,
      email
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get all users (GET /api/users)
app.get('/api/users', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM users');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- GROUPS ROUTES ---

// 3. Create a new group (POST /api/groups)
app.post('/api/groups', async (req, res) => {
  const { name, created_by } = req.body;

  if (!name || !created_by) {
    return res.status(400).json({ error: 'Group name and created_by (user id) are required' });
  }

  try {
    const [result] = await db.query(
      'INSERT INTO groups_table (name, created_by) VALUES (?, ?)',
      [name, created_by]
    );
    res.status(201).json({
      id: result.insertId,
      name,
      created_by
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Get all groups (GET /api/groups)
app.get('/api/groups', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM groups_table');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- EXPENSES & SPLITS ROUTES ---

// 1. Add a new expense and split it equally (POST /api/expenses)
app.post('/api/expenses', async (req, res) => {
  const { group_id, paid_by, description, amount_rupees, split_between } = req.body;
  // split_between is an array of user IDs, e.g. [1, 2, 3]

  if (!group_id || !paid_by || !description || !amount_rupees || !Array.isArray(split_between) || split_between.length === 0) {
    return res.status(400).json({ error: 'All fields are required, and split_between must be a non-empty array of user IDs' });
  }

  // Convert rupees to integer paise to avoid decimal rounding errors
  const totalPaise = Math.round(amount_rupees * 100);
  const count = split_between.length;
  const baseShare = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;

  try {
    // 1. Insert the main expense
    const [expenseResult] = await db.query(
      'INSERT INTO expenses (group_id, paid_by, description, amount_paise) VALUES (?, ?, ?, ?)',
      [group_id, paid_by, description, totalPaise]
    );
    const expenseId = expenseResult.insertId;

    // 2. Calculate and insert each person's split
    const splits = [];
    for (let i = 0; i < count; i++) {
      // Give the leftover remainder paise (if any) one by one to the first few users
      const share = baseShare + (i < remainder ? 1 : 0);
      await db.query(
        'INSERT INTO splits (expense_id, user_id, amount_paise) VALUES (?, ?, ?)',
        [expenseId, split_between[i], share]
      );
      splits.push({ user_id: split_between[i], amount_paise: share });
    }

    res.status(201).json({
      id: expenseId,
      group_id,
      paid_by,
      description,
      amount_paise: totalPaise,
      splits
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get all expenses for a group (GET /api/groups/:groupId/expenses)
app.get('/api/groups/:groupId/expenses', async (req, res) => {
  const { groupId } = req.params;

  try {
    const [expenses] = await db.query(
      'SELECT * FROM expenses WHERE group_id = ? ORDER BY created_at DESC',
      [groupId]
    );
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});