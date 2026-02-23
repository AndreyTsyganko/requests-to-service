
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('dispatcher', 'master')),
    full_name TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    problem_text TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('new', 'assigned', 'in_progress', 'done', 'canceled')) DEFAULT 'new',
    assigned_to INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (assigned_to) REFERENCES users(id)
);


CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);


CREATE INDEX IF NOT EXISTS idx_requests_assigned_to ON requests(assigned_to);


INSERT OR IGNORE INTO users (username, role, full_name) VALUES 
('dispatcher', 'dispatcher', 'Иванов Иван (диспетчер)'),
('master1', 'master', 'Петров Пётр (мастер)'),
('master2', 'master', 'Сидоров Иван (мастер)');
