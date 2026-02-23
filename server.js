const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, 'public')));


const sessions = new Map();

app.use((req, res, next) => {
    if (req.path === '/' || req.path.startsWith('/public') || req.path === '/login' || req.path === '/api/login') {
        return next();
    }
    
    const token = req.headers['x-session-token'] || req.query.token;
    
    if (!token || !sessions.has(token)) {
        return res.status(401).json({ error: 'Не авторизован' });
    }
    
    req.user = sessions.get(token);
    next();
});

app.post('/api/login', async (req, res) => {
    try {
        const { username } = req.body;
        
        if (!username) {
            return res.status(400).json({ error: 'Имя пользователя обязательно' });
        }
        
        const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);
        
        if (!user) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        
        const token = Math.random().toString(36).substring(2, 15) + 
                    Math.random().toString(36).substring(2, 15);
        
        sessions.set(token, {
            id: user.id,
            username: user.username,
            role: user.role,
            fullName: user.full_name
        });
        
        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                fullName: user.full_name
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.post('/api/logout', (req, res) => {
    const token = req.headers['x-session-token'];
    if (token) {
        sessions.delete(token);
    }
    res.json({ success: true });
});


app.get('/api/masters', async (req, res) => {
    try {
        const masters = await db.all('SELECT id, username, full_name FROM users WHERE role = "master"');
        res.json(masters);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.post('/api/requests', async (req, res) => {
    try {
        const { clientName, phone, address, problemText } = req.body;
        
        // Валидация
        if (!clientName || !phone || !address || !problemText) {
            return res.status(400).json({ error: 'Все поля обязательны' });
        }
        
        const result = await db.run(
            `INSERT INTO requests (client_name, phone, address, problem_text, status) 
            VALUES (?, ?, ?, ?, 'new')`,
            [clientName, phone, address, problemText]
        );
        
        const newRequest = await db.get('SELECT * FROM requests WHERE id = ?', [result.lastID]);
        
        res.status(201).json(newRequest);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.get('/api/requests', async (req, res) => {
    try {
        const { status } = req.query;
        
        let sql = `
            SELECT r.*, u.full_name as assigned_to_name 
            FROM requests r
            LEFT JOIN users u ON r.assigned_to = u.id
        `;
        let params = [];
        
        if (status) {
            sql += ' WHERE r.status = ?';
            params.push(status);
        }
        
        sql += ' ORDER BY r.created_at DESC';
        
        const requests = await db.all(sql, params);
        res.json(requests);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});


app.get('/api/requests/my', async (req, res) => {
    try {
        if (req.user.role !== 'master') {
            return res.status(403).json({ error: 'Доступ только для мастеров' });
        }
        
        const requests = await db.all(
            `SELECT r.*, u.full_name as assigned_to_name 
                FROM requests r
                LEFT JOIN users u ON r.assigned_to = u.id
                WHERE r.assigned_to = ?
                ORDER BY r.created_at DESC`,
            [req.user.id]
        );
        
        res.json(requests);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.patch('/api/requests/:id/assign', async (req, res) => {
    try {
        if (req.user.role !== 'dispatcher') {
            return res.status(403).json({ error: 'Доступ только для диспетчера' });
        }
        
        const { id } = req.params;
        const { masterId } = req.body;
        

        const master = await db.get('SELECT * FROM users WHERE id = ? AND role = "master"', [masterId]);
        if (!master) {
            return res.status(400).json({ error: 'Мастер не найден' });
        }
        

        const request = await db.get('SELECT status FROM requests WHERE id = ?', [id]);
        if (!request) {
            return res.status(404).json({ error: 'Заявка не найдена' });
        }
        
        if (request.status !== 'new') {
            return res.status(400).json({ error: 'Можно назначать только новые заявки' });
        }
        
        await db.run(
            `UPDATE requests 
                SET assigned_to = ?, status = 'assigned', updated_at = CURRENT_TIMESTAMP 
                WHERE id = ?`,
            [masterId, id]
        );
        
        const updatedRequest = await db.get(
            `SELECT r.*, u.full_name as assigned_to_name 
                FROM requests r
                LEFT JOIN users u ON r.assigned_to = u.id
                WHERE r.id = ?`,
            [id]
        );
        
        res.json(updatedRequest);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.patch('/api/requests/:id/cancel', async (req, res) => {
    try {
        if (req.user.role !== 'dispatcher') {
            return res.status(403).json({ error: 'Доступ только для диспетчера' });
        }
        
        const { id } = req.params;
        
        await db.run(
            `UPDATE requests 
                SET status = 'canceled', updated_at = CURRENT_TIMESTAMP 
                WHERE id = ? AND status IN ('new', 'assigned')`,
            [id]
        );
        
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.patch('/api/requests/:id/take', async (req, res) => {
    try {
        if (req.user.role !== 'master') {
            return res.status(403).json({ error: 'Доступ только для мастеров' });
        }
        
        const { id } = req.params;
        
        const result = await db.runInTransaction(async (tx) => {
            const request = await tx.get(
                'SELECT * FROM requests WHERE id = ?', 
                [id]
            );
            
            if (!request) {
                throw { status: 404, message: 'Заявка не найдена' };
            }
            

            if (request.assigned_to !== req.user.id) {
                throw { status: 403, message: 'Эта заявка назначена другому мастеру' };
            }
            
            if (request.status !== 'assigned') {
                throw { 
                    status: 409, 
                    message: `Заявка уже в статусе "${request.status}", нельзя взять в работу` 
                };
            }
            

            await tx.run(
                `UPDATE requests 
                    SET status = 'in_progress', updated_at = CURRENT_TIMESTAMP 
                    WHERE id = ? AND status = 'assigned'`,
                [id]
            );
            
            return { success: true };
        });
        
        res.json(result);
    } catch (err) {
        console.error(err);
        const status = err.status || 500;
        const message = err.message || 'Ошибка сервера';
        res.status(status).json({ error: message });
    }
});


app.patch('/api/requests/:id/complete', async (req, res) => {
    try {
        if (req.user.role !== 'master') {
            return res.status(403).json({ error: 'Доступ только для мастеров' });
        }
        
        const { id } = req.params;
        
        const request = await db.get(
            'SELECT * FROM requests WHERE id = ? AND assigned_to = ?', 
            [id, req.user.id]
        );
        
        if (!request) {
            return res.status(404).json({ error: 'Заявка не найдена или назначена другому мастеру' });
        }
        
        if (request.status !== 'in_progress') {
            return res.status(400).json({ error: 'Можно завершать только заявки в работе' });
        }
        
        await db.run(
            `UPDATE requests 
                SET status = 'done', updated_at = CURRENT_TIMESTAMP 
                WHERE id = ?`,
            [id]
        );
        
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.listen(PORT, () => {
    console.log(`Сервер запущен на http://localhost:${PORT}`);
    console.log(`- Создание заявки: http://localhost:${PORT}`);
    console.log(`- Панель диспетчера: http://localhost:${PORT}/dispatcher.html`);
    console.log(`- Панель мастера: http://localhost:${PORT}/master.html`);
});
