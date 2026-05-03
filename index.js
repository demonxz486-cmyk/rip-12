const { Telegraf, session } = require('telegraf');
const http = require('http');
require('dotenv').config();

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('КРИТИЧЕСКАЯ ОШИБКА: BOT_TOKEN не найден.');
  process.exit(1);
}

const bot = new Telegraf(token);

// Простейшее хранилище для анти-спама (Rate Limiting)
const userRequests = new Map();
const LIMIT_MS = 2000; // Ограничение: 1 запрос в 2 секунды

// Middleware для предотвращения флуда и атак на отказ в обслуживании (Stress Test Requirement)
bot.use(async (ctx, next) => {
  if (ctx.from) {
    const now = Date.now();
    const lastRequest = userRequests.get(ctx.from.id) || 0;
    if (now - lastRequest < LIMIT_MS) {
      if (ctx.updateType === 'message') {
        return ctx.reply('⚠️ Пожалуйста, не спамьте. Подождите пару секунд.');
      }
      return;
    }
    userRequests.set(ctx.from.id, now);
  }
  return next();
});

const questions = [
  {
    question: 'Какой язык программирования используется для разработки этого бота?',
    options: ['Java', 'Python', 'JavaScript', 'C++'],
    correct_id: 2,
    explanation: 'Этот бот написан на Node.js с использованием JavaScript.'
  },
  {
    question: 'Какая планета самая большая в Солнечной системе?',
    options: ['Земля', 'Юпитер', 'Сатурн', 'Марс'],
    correct_id: 1,
    explanation: 'Юпитер — самая большая планета нашей системы.'
  },
  {
    question: 'Кто является создателем Telegram?',
    options: ['Билл Гейтс', 'Марк Цукерберг', 'Павел Дуров', 'Стив Джобс'],
    correct_id: 2,
    explanation: 'Павел Дуров основал Telegram в 2013 году.'
  }
];

bot.start(async (ctx) => {
  try {
    await ctx.reply('Привет! Я стабильный бот-викторина. Нажми /quiz для начала.');
  } catch (err) {
    console.error('Ошибка в start handler:', err);
  }
});

bot.command('quiz', async (ctx) => {
  try {
    const randomIdx = Math.floor(Math.random() * questions.length);
    const q = questions[randomIdx];

    await ctx.replyWithPoll(q.question, q.options, {
      is_anonymous: false,
      allows_multiple_answers: false,
      correct_option_id: q.correct_id,
      type: 'quiz',
      explanation: q.explanation
    });
  } catch (err) {
    console.error('Ошибка в quiz command:', err.message);
    await ctx.reply('Не удалось запустить викторину. Попробуйте позже.').catch(() => {});
  }
});

// Health-check сервер для мониторинга (Render/Koyeb)
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ status: 'ok', uptime: process.uptime() }));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`[Health-check] Сервер запущен на порту ${PORT}`);
});

// Глобальная обработка ошибок Telegraf
bot.catch((err, ctx) => {
  console.error(`[Telegraf Error] Ошибка для update ${ctx.update.update_id}:`, err);
});

// Обработка системных ошибок
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});

// Graceful Shutdown
const stopBot = (signal) => {
  console.log(`Получен сигнал ${signal}. Остановка бота...`);
  bot.stop(signal);
  server.close();
};

process.once('SIGINT', () => stopBot('SIGINT'));
process.once('SIGTERM', () => stopBot('SIGTERM'));

bot.launch().then(() => {
  console.log('🚀 Бот викторины успешно запущен и защищен.');
}).catch(err => {
  console.error('Ошибка при запуске бота:', err);
  process.exit(1);
});