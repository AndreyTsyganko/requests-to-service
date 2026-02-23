
const axios = require('axios');


const REQUEST_ID = 1; 
const MASTER_TOKEN = 'тут_токен_мастера'; 

async function takeRequest(id) {
  try {
    console.log(`[${new Date().toISOString()}] Отправка запроса...`);
    const res = await axios.patch(`http://localhost:3000/api/requests/${id}/take`, {}, {
      headers: { 'x-session-token': MASTER_TOKEN }
    });
    console.log(`[${new Date().toISOString()}] ✅ Успех:`, res.data);
  } catch (err) {
    console.log(`[${new Date().toISOString()}] ❌ Ошибка:`, err.response?.data || err.message);
  }
}

console.log('🚀 Запуск теста гонки...');
Promise.all([
  takeRequest(REQUEST_ID),
  takeRequest(REQUEST_ID)
]).then(() => {
  console.log('🏁 Тест завершён');
});
