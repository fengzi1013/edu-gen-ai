const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'edu-gen-ai-secret-key-2024';

module.exports = (db) => {
  const router = require('express').Router();

  // 提交反馈（无需登录）
  router.post('/:caseId', (req, res) => {
    try {
      const { caseId } = req.params;
      const { data } = req.body;

      if (!data) {
        return res.status(400).json({ error: '反馈内容必填' });
      }

      // 检查案例是否存在
      const caseItem = db.prepare('SELECT id FROM cases WHERE id = ?').get(caseId);
      if (!caseItem) {
        return res.status(404).json({ error: '案例不存在' });
      }

      // 保存反馈
      const result = db.prepare(
        'INSERT INTO feedbacks (case_id, data) VALUES (?, ?)'
      ).run(caseId, JSON.stringify(data));

      res.json({ message: '提交成功', feedbackId: result.lastInsertRowid });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取案例的反馈统计
  router.get('/:caseId/stats', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    // 需要登录才能查看
    if (!token) {
      return res.status(401).json({ error: '请先登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const { caseId } = req.params;

      // 检查案例归属
      const caseItem = db.prepare('SELECT user_id FROM cases WHERE id = ?').get(caseId);
      if (!caseItem) {
        return res.status(404).json({ error: '案例不存在' });
      }
      if (caseItem.user_id !== decoded.id) {
        return res.status(403).json({ error: '无权限查看' });
      }

      // 获取所有反馈
      const feedbacks = db.prepare(
        'SELECT data, created_at FROM feedbacks WHERE case_id = ? ORDER BY created_at DESC'
      ).all(caseId);

      // 简单统计
      const total = feedbacks.length;
      const latest = feedbacks.slice(0, 10).map(f => ({
        data: JSON.parse(f.data),
        time: f.created_at
      }));

      res.json({
        total,
        feedbacks: latest
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // 获取所有反馈（分页）
  router.get('/:caseId', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: '请先登录' });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const { caseId } = req.params;
      const { page = 1, limit = 20 } = req.query;
      const offset = (page - 1) * limit;

      // 检查案例归属
      const caseItem = db.prepare('SELECT user_id FROM cases WHERE id = ?').get(caseId);
      if (!caseItem) {
        return res.status(404).json({ error: '案例不存在' });
      }
      if (caseItem.user_id !== decoded.id) {
        return res.status(403).json({ error: '无权限查看' });
      }

      const feedbacks = db.prepare(
        'SELECT * FROM feedbacks WHERE case_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?'
      ).all(caseId, parseInt(limit), offset);

      const total = db.prepare('SELECT COUNT(*) as total FROM feedbacks WHERE case_id = ?').get(caseId);

      res.json({
        feedbacks: feedbacks.map(f => ({
          ...f,
          data: JSON.parse(f.data)
        })),
        total: total.total,
        page: parseInt(page),
        limit: parseInt(limit)
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};