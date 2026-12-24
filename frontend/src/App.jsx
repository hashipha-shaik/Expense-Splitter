import { useState, useEffect } from 'react';

const API_URL = 'http://localhost:5000';

function App() {
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState([]);

  // Form inputs for new user
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');

  // Form inputs for new group
  const [groupName, setGroupName] = useState('');
  const [createdBy, setCreatedBy] = useState('');

  const [message, setMessage] = useState('');

  // 1. Fetch users and groups when the page first loads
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

      // Default the "Created by" dropdown to the first user if not set yet
      if (usersData.length > 0 && !createdBy) {
        setCreatedBy(usersData[0].id);
      }
    } catch (err) {
      setMessage('Could not connect to backend. Is server.js running?');
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // 2. Add a new user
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
    fetchData(); // Refresh the list from MySQL
  };

  // 3. Add a new group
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
    fetchData(); // Refresh the list from MySQL
  };

  return (
    <div style={{ maxWidth: '700px', margin: '40px auto', fontFamily: 'sans-serif', padding: '0 16px' }}>
      <h1>Expense Splitter</h1>
      {message && <p style={{ color: '#2563eb', fontWeight: 'bold' }}>{message}</p>}

      {/* USERS SECTION */}
      <section style={{ marginBottom: '32px' }}>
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
      <section>
        <h2>Groups</h2>
        <ul>
          {groups.map((g) => (
            <li key={g.id}>
              <strong>{g.name}</strong> (Created by User ID: {g.created_by})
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
    </div>
  );
}

export default App;
