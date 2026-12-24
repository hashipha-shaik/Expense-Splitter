import { useState, useEffect } from 'react';

const API_URL = 'http://localhost:5000';

function App() {
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [settlements, setSettlements] = useState([]);

  // Form inputs for new user
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');

  // Form inputs for new group
  const [groupName, setGroupName] = useState('');
  const [createdBy, setCreatedBy] = useState('');

  // Form inputs for new expense
  const [description, setDescription] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [splitBetween, setSplitBetween] = useState([]);

  const [message, setMessage] = useState('');

  // Helper: turn user ID into user name for display
  const getUserName = (id) => {
    const user = users.find((u) => u.id === Number(id));
    return user ? user.name : `User ${id}`;
  };

  // 1. Fetch users and groups when the page loads
  const fetchData = async () => {
    try {
      const [usersRes, groupsRes] = await Promise.all([
        fetch(`${API_URL}/api/users`),
        fetch(`${API_URL}/api/groups`)
      ]);
      const usersData = await usersRes.json();
      const groupsData = await groupsRes.json();
      setUsers(usersData);
      setGroups(groupsData);

      if (usersData.length > 0) {
        if (!createdBy) setCreatedBy(usersData[0].id);
        if (!paidBy) setPaidBy(usersData[0].id);
      }
      if (groupsData.length > 0 && !selectedGroupId) {
        setSelectedGroupId(groupsData[0].id);
      }
    } catch (err) {
      setMessage('Could not connect to backend. Is server.js running?');
    }
  };

  // 2. Fetch expenses AND balances/settlements whenever the selected group changes
  const fetchGroupDetails = async (groupId) => {
    if (!groupId) return;
    try {
      const [expRes, balRes] = await Promise.all([
        fetch(`${API_URL}/api/groups/${groupId}/expenses`),
        fetch(`${API_URL}/api/groups/${groupId}/balances`)
      ]);
      const expData = await expRes.json();
      const balData = await balRes.json();

      setExpenses(expData);
      setBalances(balData.balances || []);
      setSettlements(balData.settlements || []);
    } catch (err) {
      setMessage('Could not load group details.');
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchGroupDetails(selectedGroupId);
  }, [selectedGroupId]);

  // Toggle a user checkbox in splitBetween
  const handleToggleSplitUser = (userId) => {
    setSplitBetween((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  // Add a new user
  const handleAddUser = async (e) => {
    e.preventDefault();
    setMessage('');

    const res = await fetch(`${API_URL}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: userName, email: userEmail })
    });

    const data = await res.json();
    if (!res.ok) {
      setMessage(`Error: ${data.error}`);
      return;
    }

    setUserName('');
    setUserEmail('');
    setMessage(`Added user: ${data.name}`);
    fetchData();
  };

  // Add a new group
  const handleAddGroup = async (e) => {
    e.preventDefault();
    setMessage('');

    const res = await fetch(`${API_URL}/api/groups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: groupName, created_by: Number(createdBy) })
    });

    const data = await res.json();
    if (!res.ok) {
      setMessage(`Error: ${data.error}`);
      return;
    }

    setGroupName('');
    setMessage(`Created group: ${data.name}`);
    await fetchData();
    setSelectedGroupId(data.id);
  };

  // Add a new expense
  const handleAddExpense = async (e) => {
    e.preventDefault();
    setMessage('');

    if (splitBetween.length === 0) {
      setMessage('Error: Please select at least one person to split the expense.');
      return;
    }

    const res = await fetch(`${API_URL}/api/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        group_id: Number(selectedGroupId),
        paid_by: Number(paidBy),
        description,
        amount_rupees: Number(amountRupees),
        split_between: splitBetween
      })
    });

    const data = await res.json();
    if (!res.ok) {
      setMessage(`Error: ${data.error}`);
      return;
    }

    setDescription('');
    setAmountRupees('');
    setSplitBetween([]);
    setMessage(`Added expense: ${data.description} (₹${(data.amount_paise / 100).toFixed(2)})`);
    fetchGroupDetails(selectedGroupId); // Refreshes expenses, balances, and settlements!
  };

  return (
    <div style={{ maxWidth: '750px', margin: '40px auto', fontFamily: 'sans-serif', padding: '0 16px' }}>
      <h1>Expense Splitter</h1>
      {message && <p style={{ color: '#2563eb', fontWeight: 'bold' }}>{message}</p>}

      {/* USERS SECTION */}
      <section style={{ marginBottom: '28px', paddingBottom: '16px', borderBottom: '1px solid #ddd' }}>
        <h2>Users</h2>
        <ul>
          {users.map((u) => (
            <li key={u.id}>
              <strong>{u.name}</strong> ({u.email}) — ID: {u.id}
            </li>
          ))}
        </ul>

        <form onSubmit={handleAddUser} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="Name"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            required
          />
          <input
            type="email"
            placeholder="Email"
            value={userEmail}
            onChange={(e) => setUserEmail(e.target.value)}
            required
          />
          <button type="submit">Add User</button>
        </form>
      </section>

      {/* GROUPS SECTION */}
      <section style={{ marginBottom: '28px', paddingBottom: '16px', borderBottom: '1px solid #ddd' }}>
        <h2>Groups</h2>
        <ul>
          {groups.map((g) => (
            <li key={g.id}>
              <strong>{g.name}</strong> (Created by {getUserName(g.created_by)})
            </li>
          ))}
        </ul>

        <form onSubmit={handleAddGroup} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="Group name"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            required
          />
          <select value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} required>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <button type="submit">Create Group</button>
        </form>
      </section>

      {/* EXPENSES SECTION */}
      <section style={{ marginBottom: '28px', paddingBottom: '16px', borderBottom: '1px solid #ddd' }}>
        <h2>Expenses</h2>

        <div style={{ marginBottom: '16px' }}>
          <label>
            <strong>Select Group: </strong>
            <select
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Add Expense Form */}
        <form
          onSubmit={handleAddExpense}
          style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', maxWidth: '420px' }}
        >
          <input
            type="text"
            placeholder="Description (e.g., Cab, Dinner)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Amount in ₹"
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            required
          />
          <label>
            Paid by:{' '}
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} required>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>

          <div>
            <strong>Split between:</strong>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '4px' }}>
              {users.map((u) => (
                <label key={u.id}>
                  <input
                    type="checkbox"
                    checked={splitBetween.includes(u.id)}
                    onChange={() => handleToggleSplitUser(u.id)}
                  />{' '}
                  {u.name}
                </label>
              ))}
            </div>
          </div>

          <button type="submit">Add Expense</button>
        </form>

        {/* Expense List */}
        <h3>Group Expenses</h3>
        {expenses.length === 0 ? (
          <p>No expenses recorded for this group yet.</p>
        ) : (
          <ul>
            {expenses.map((exp) => (
              <li key={exp.id}>
                <strong>{exp.description}</strong> — ₹{(exp.amount_paise / 100).toFixed(2)} (paid by {getUserName(exp.paid_by)})
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* BALANCES & SETTLE-UP SECTION */}
      <section>
        <h2>Balances & Settle-Up</h2>

        <h3>Net Balances</h3>
        {balances.length === 0 ? (
          <p>No balances yet for this group.</p>
        ) : (
          <ul>
            {balances.map((b) => {
              const color =
                b.net_paise > 0 ? '#16a34a' : b.net_paise < 0 ? '#dc2626' : '#52525b';
              const statusText =
                b.net_paise > 0
                  ? `gets back ₹${b.net_rupees}`
                  : b.net_paise < 0
                    ? `owes ₹${(Math.abs(b.net_paise) / 100).toFixed(2)}`
                    : 'is settled up';

              return (
                <li key={b.user_id} style={{ color, marginBottom: '4px' }}>
                  <strong>{b.name}</strong>: {statusText}
                </li>
              );
            })}
          </ul>
        )}

        <h3>Who Pays Whom</h3>
        {settlements.length === 0 ? (
          <p>Everyone is all settled up!</p>
        ) : (
          <ul>
            {settlements.map((s, idx) => (
              <li key={idx} style={{ marginBottom: '6px' }}>
                <strong>{s.from}</strong> pays <strong>{s.to}</strong> — <strong>₹{s.amount_rupees}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default App;
