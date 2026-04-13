const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

const JWT_SECRET = process.env.JWT_SECRET || 'edu-gen-ai-secret-key-2024';
const DAILY_LIMIT = parseInt(process.env.DAILY_LIMIT) || 10;

module.exports = (db) => {
  const router = require('express').Router();

  // 文件上传配置
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadDir = path.join(__dirname, '../uploads/pdfs');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      cb(null, uniqueSuffix + path.extname(file.originalname));
    }
  });

  const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    fileFilter: (req, file, cb) => {
      if (file.mimetype === 'application/pdf') {
        cb(null, true);
      } else {
        cb(new Error('只能上传 PDF 文件'));
      }
    }
  });

  // 检查并更新每日次数
  const checkDailyLimit = (userId) => {
    const user = db.prepare('SELECT daily_usage, last_usage_date FROM users WHERE id = ?').get(userId);
    const today = new Date().toISOString().split('T')[0];

    if (user.last_usage_date !== today) {
      // 新的一天，重置计数
      db.prepare('UPDATE users SET daily_usage = 0, last_usage_date = ? WHERE id = ?').run(today, userId);
      return 0;
    }
    return user.daily_usage;
  };

  // 调用 AI 生成交互网页
  const generateInteractiveHTML = async (pdfContent, userApiKey) => {
    const apiKey = userApiKey || process.env.DEFAULT_API_KEY;
    const baseURL = process.env.AI_BASE_URL || 'https://api.deepseek.com/v1';
    const model = process.env.AI_MODEL || 'deepseek-chat';

    const prompt = `你是一个教育网页设计师。根据用户上传的教材PDF内容，生成一个交互式的教育网页。

要求：
1. 网页要美观、现代化，适合教学使用
2. 包含多种交互元素：选择题、填空题、拖拽排序、点击显示答案等
3. 使用纯 HTML + CSS + JavaScript，不需要外部依赖
4. 内容基于提供的教材摘要
5. 生成完整的单个 HTML 文件代码

生成的网页应该包含：
- 清晰的标题
- 教学内容展示
- 至少3-5个交互练习
- 简单的表单收集学生反馈（不发送数据，只是展示）

请直接输出完整的HTML代码，不要其他解释。`;

    try {
      const response = await axios.post(
        `${baseURL}/chat/completions`,
        {
          model,
          messages: [
            { role: 'system', content: prompt },
            { role: 'user', content: `以下是教材内容摘要：\n\n${pdfContent}` }
          ],
          temperature: 0.7
        },
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data.choices[0].message.content;
    } catch (error) {
      console.error('AI 调用失败:', error.message);
      throw new Error('AI 生成失败: ' + error.message);
    }
  };

  // 上传 PDF 并生成交互网页
  router.post('/upload', upload.single('pdf'), async (req, res) => {
    try {
      const token = req.headers.authorization?.replace('Bearer ', '');
      if (!token) {
        return res.status(401).json({ error: '请先登录' });
      }

      const decoded = jwt.verify(token, JWT_SECRET);

      if (!req.file) {
        return res.status(400).json({ error: '请上传 PDF 文件' });
      }

      // 检查每日次数限制
      const currentUsage = checkDailyLimit(decoded.id);
      const user = db.prepare('SELECT api_key FROM users WHERE id = ?').get(decoded.id);

      // 如果用户没有配置自己的 API Key，则检查次数
      if (!user.api_key && currentUsage >= DAILY_LIMIT) {
        return res.status(429).json({
          error: '今日次数已用完',
          message: `免费用户每天限制 ${DAILY_LIMIT} 次，请配置自己的 API Key 或明天再来`,
          needApiKey: true
        });
      }

      // 这里简化处理：实际上应该用 PDF 解析库提取文本
      // 暂时用文件名作为模拟内容
      const pdfContent = `教材: ${req.file.originalname}\n文件大小: ${(req.file.size / 1024).toFixed(2)} KB`;

      // 调用 AI 生成 HTML
      const htmlContent = await generateInteractiveHTML(pdfContent, user.api_key);

      // 保存案例
      const result = db.prepare(
        'INSERT INTO cases (title, description, html_content, user_id) VALUES (?, ?, ?, ?)'
      ).run(
        req.file.originalname.replace('.pdf', ''),
        '由 PDF 自动生成',
        htmlContent,
        decoded.id
      );

      // 更新使用次数
      if (!user.api_key) {
        const today = new Date().toISOString().split('T')[0];
        db.prepare('UPDATE users SET daily_usage = daily_usage + 1, last_usage_date = ? WHERE id = ?')
          .run(today, decoded.id);
      }

      res.json({
        message: '生成成功',
        caseId: result.lastInsertRowid,
        html: htmlContent
      });
    } catch (error) {
      console.error('处理失败:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};