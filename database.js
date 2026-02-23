const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');


const dbPath = path.join(__dirname, 'requests.db');


const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Ошибка подключения к БД:', err.message);
    } else {
        console.log('Подключено к SQLite базе данных');
        
        const initSQL = fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8');
        
        const statements = initSQL.split(';').filter(stmt => stmt.trim() !== '');
        
        db.serialize(() => {
            statements.forEach(statement => {
                if (statement.trim()) {
                    db.run(statement, (err) => {
                        if (err) {
                            console.error('Ошибка выполнения SQL:', err.message);
                            console.error('Запрос:', statement);
                        }
                    });
                }
            });
        });
    }
});


const dbPromise = {
    get: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.get(sql, params, (err, result) => {
                if (err) reject(err);
                else resolve(result);
            });
        });
    },
    
    all: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    },
    
    run: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve({ lastID: this.lastID, changes: this.changes });
            });
        });
    },
    

    runInTransaction: (callback) => {
        return new Promise((resolve, reject) => {
            db.serialize(() => {
                db.run('BEGIN TRANSACTION');
                
                try {
                    const txDb = {
                        get: (sql, params) => {
                            return new Promise((resolve, reject) => {
                                db.get(sql, params, (err, result) => {
                                    if (err) reject(err);
                                    else resolve(result);
                                });
                            });
                        },
                        run: (sql, params) => {
                            return new Promise((resolve, reject) => {
                                db.run(sql, params, function(err) {
                                    if (err) reject(err);
                                    else resolve({ lastID: this.lastID, changes: this.changes });
                                });
                            });
                        }
                    };
                    
                    const result = callback(txDb);
                    
                    if (result && typeof result.then === 'function') {
                        
                        result
                            .then(res => {
                                db.run('COMMIT', () => resolve(res));
                            })
                            .catch(err => {
                                db.run('ROLLBACK', () => reject(err));
                            });
                    } else {
                        
                        db.run('COMMIT', () => resolve(result));
                    }
                } catch (err) {
                    db.run('ROLLBACK', () => reject(err));
                }
            });
        });
    }
};

module.exports = dbPromise;
