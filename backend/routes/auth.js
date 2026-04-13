const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const JWT_SECRET = process.env.JWT_SECRET || 'edu-gen-ai-secret-key-2024';

module.exports = (db) => {
  const router = require('express').Router();

  // 注册
  router.post('/register', async (req, res) => {
    try {
      const { username, password, email } = req.body;
      
      if (!username || !password) {
        return res.status(400).json({ error: '用户名和密码必填' });
      }

      // 检查用户是否存在
      const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
      if (existingUser) {
        return res.status(400).json({ error: '用户名已存在' });
      }

      // 加密密码
      const hashedPassword = await bcrypt.hash(password, 10);

      // 创建用户
      const result = db.prepare(
        'INSERT INTO users (username, password, email) VALUES (?, ?, ?)'
      ).run(username, hashedPassword, email || '');

      res.json({ message: '注册成功', userId: result.lastInsertRowid });
    } catch (error) {
      res.status(500).json({ error: '注册失败: ' + error.message });
    }
  });

  // 登录
  router.post('/login', async (req, res) => {
    try {
      const { username, password } = req.body;

      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
      if (!user) {
        return res.status(401).json({ error: '用户名或密码错误' });
      }

      const validPassword = await bcrypt.compare(password, user.password);
      if (!validPassword) {
        return res.status(401).json({ error: '用户名或密码错误' });
      }

      // 生成 token
      const token = jwt.sign(
        { id: user.id, username: user.username },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          apiKey: user.api_key
        }
      });
    } catch (error) {
      res.status(500).json({ error: '登录失败: ' + error.message });
    }
  });

  // 获取用户信息
  router.get('/me', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: '未登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const user = db.prepare('SELECT id, username, email, api_key, daily_usage FROM users WHERE id = ?').get(decoded.id);
      res.json(user);
    } catch (error) {
      res.status(401).json({ error: 'token无效' });
    }
  });

  // 更新 API Key
  router.post('/api-key', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: '未登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const { apiKey } = req.body;

      db.prepare('UPDATE users SET api_key = ? WHERE id = ?').run(apiKey || '', decoded.id);
      res.json({ message: 'API Key 已更新' });
    } catch (error) {
      res.status(401).json({ error: 'token无效' });
    }
  });

  return router;
};