const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'edu-gen-ai-secret-key-2024';

module.exports = (db) => {
  const router = require('express').Router();

  // 获取案例列表
  router.get('/', (req, res) => {
    try {
      const { page = 1, limit = 20, search = '' } = req.query;
      const offset = (page - 1) * limit;

      let query = 'SELECT c.*, u.username FROM cases c LEFT JOIN users u ON c.user_id = u.id';
      let countQuery = 'SELECT COUNT(*) as total FROM cases';
      let params = [];

      if (search) {
        query += ' WHERE c.title LIKE ? OR c.description LIKE ?';
        countQuery += ' WHERE title LIKE ? OR description LIKE ?';
        params = [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`];
      }

      query += ' ORDER BY c.created_at DESC LIMIT ? OFFSET ?';
      params.push(parseInt(limit), offset);

      const cases = db.prepare(query).all(...params.slice(0, -2));
      const total = db.prepare(countQuery).get(...params.slice(-2, 0));

      res.json({
        cases,
        total: total.total,
        page: parseInt(page),
        limit: parseInt(limit)
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取单个案例
  router.get('/:id', (req, res) => {
    try {
      const caseItem = db.prepare(
        'SELECT c.*, u.username FROM cases c LEFT JOIN users u ON c.user_id = u.id WHERE c.id = ?'
      ).get(req.params.id);

      if (!caseItem) {
        return res.status(404).json({ error: '案例不存在' });
      }

      res.json(caseItem);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // 创建案例
  router.post('/', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: '请先登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const { title, description, htmlContent } = req.body;

      if (!title || !htmlContent) {
        return res.status(400).json({ error: '标题和内容必填' });
      }

      const result = db.prepare(
        'INSERT INTO cases (title, description, html_content, user_id) VALUES (?, ?, ?, ?)'
      ).run(title, description || '', htmlContent, decoded.id);

      res.json({ message: '创建成功', caseId: result.lastInsertRowid });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // 更新案例
  router.put('/:id', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: '请先登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const { title, description, htmlContent } = req.body;

      // 检查权限
      const existingCase = db.prepare('SELECT user_id FROM cases WHERE id = ?').get(req.params.id);
      if (!existingCase) {
        return res.status(404).json({ error: '案例不存在' });
      }
      if (existingCase.user_id !== decoded.id) {
        return res.status(403).json({ error: '无权限修改' });
      }

      db.prepare(
        'UPDATE cases SET title = ?, description = ?, html_content = ? WHERE id = ?'
      ).run(title, description || '', htmlContent, req.params.id);

      res.json({ message: '更新成功' });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // 删除案例
  router.delete('/:id', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: '请先登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);

      const existingCase = db.prepare('SELECT user_id FROM cases WHERE id = ?').get(req.params.id);
      if (!existingCase) {
        return res.status(404).json({ error: '案例不存在' });
      }
      if (existingCase.user_id !== decoded.id) {
        return res.status(403).json({ error: '无权限删除' });
      }

      db.prepare('DELETE FROM cases WHERE id = ?').run(req.params.id);
      res.json({ message: '删除成功' });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // 复制案例
  router.post('/:id/copy', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: '请先登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const originalCase = db.prepare('SELECT * FROM cases WHERE id = ?').get(req.params.id);

      if (!originalCase) {
        return res.status(404).json({ error: '案例不存在' });
      }

      const result = db.prepare(
        'INSERT INTO cases (title, description, html_content, user_id) VALUES (?, ?, ?, ?)'
      ).run(
        originalCase.title + ' (副本)',
        originalCase.description,
        originalCase.html_content,
        decoded.id
      );

      res.json({ message: '复制成功', caseId: result.lastInsertRowid });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};