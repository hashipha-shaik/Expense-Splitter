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

// --- SETTLE-UP / BALANCES ROUTE ---

// Get net balances and simplified settle-up instructions for a group
app.get('/api/groups/:groupId/balances', async (req, res) => {
  const { groupId } = req.params;

  try {
    // 1. Get all users so we can show names instead of just IDs
    const [users] = await db.query('SELECT id, name FROM users');
    const userNames = {};
    users.forEach(u => {
      userNames[u.id] = u.name;
    });

    // 2. Get all expenses in this group (who PAID)
    const [expenses] = await db.query(
      'SELECT id, paid_by, amount_paise FROM expenses WHERE group_id = ?',
      [groupId]
    );

    // 3. Get all splits for those expenses (who OWES)
    const [splits] = await db.query(
      `SELECT s.user_id, s.amount_paise
       FROM splits s
       JOIN expenses e ON s.expense_id = e.id
       WHERE e.group_id = ?`,
      [groupId]
    );

    // 4. Calculate each person's net balance (paid - owed) in paise
    const balanceMap = {};

    expenses.forEach(exp => {
      balanceMap[exp.paid_by] = (balanceMap[exp.paid_by] || 0) + exp.amount_paise;
    });

    splits.forEach(sp => {
      balanceMap[sp.user_id] = (balanceMap[sp.user_id] || 0) - sp.amount_paise;
    });

    // 5. Format balances and separate into debtors (owe money) and creditors (receive money)
    const balances = [];
    const debtors = [];
    const creditors = [];

    for (const [userId, paise] of Object.entries(balanceMap)) {
      const name = userNames[userId] || `User ${userId}`;
      balances.push({
        user_id: Number(userId),
        name,
        net_paise: paise,
        net_rupees: (paise / 100).toFixed(2)
      });

      if (paise < 0) {
        debtors.push({ user_id: Number(userId), name, amount: -paise });
      } else if (paise > 0) {
        creditors.push({ user_id: Number(userId), name, amount: paise });
      }
    }

    // 6. Match debtors to creditors to create settle-up transactions
    const settlements = [];
    let i = 0; // debtor pointer
    let j = 0; // creditor pointer

    while (i < debtors.length && j < creditors.length) {
      const payAmount = Math.min(debtors[i].amount, creditors[j].amount);

      settlements.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount_paise: payAmount,
        amount_rupees: (payAmount / 100).toFixed(2)
      });

      debtors[i].amount -= payAmount;
      creditors[j].amount -= payAmount;

      if (debtors[i].amount === 0) i++;
      if (creditors[j].amount === 0) j++;
    }

    res.json({
      group_id: Number(groupId),
      balances,
      settlements
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});