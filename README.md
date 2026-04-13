# EduGenAI - AI驱动的交互式教育网页生成平台

AI 驱动的交互式教育网页生成平台，让老师轻松创建交互式教学页面。

## 功能特性

- 📚 **案例库** - 浏览、搜索、复制优秀的交互式教学案例
- 🤖 **AI 生成** - 上传教材 PDF，AI 自动生成交互式网页
- 💬 **反馈收集** - 学生反馈实时收集与可视化
- 🔑 **自定义 API** - 用户可配置自己的 API Key，解锁无限次数

## 快速开始

### 1. 安装依赖

```bash
cd backend
npm install
```

### 2. 配置环境

```bash
cp .env.example .env
# 编辑 .env，填入你的 API Key
```

### 3. 启动服务

```bash
npm start
```

服务启动后访问 `http://localhost:3000`

## 部署到 Render

### 部署步骤

1. 将代码推送到 GitHub
2. 登录 [Render](https://render.com) 并连接 GitHub
3. 创建新的 Web Service
4. 配置如下：
   - Build Command: `cd backend && npm install`
   - Start Command: `npm start`
   - Environment: `Node`

### 环境变量

在 Render 后台添加：
- `JWT_SECRET`: 你的JWT密钥（必填）
- `OPENAI_API_KEY`: 你的OpenAI API Key（可选）
- `DEEPSEEK_API_KEY`: 你的DeepSeek API Key（可选）
- `PORT`: 3000

## 技术栈

- **后端**: Node.js + Express
- **数据库**: SQLite (better-sqlite3)
- **前端**: Vue 3 + 原生 JS
- **AI**: DeepSeek / OpenAI API

## 许可证

MIT
