# Tomcat 日志分析系统

基于 Vue 3 + Node.js 的 Tomcat 日志分析平台，支持本地文件上传、远程服务器日志读取、实时日志监控等功能。

## 系统架构

- **前端**: Vue 3 + TypeScript + Element Plus + Vite
- **后端**: Node.js + Express + WebSocket
- **远程连接**: SSH2 (支持密钥和密码认证)

## 功能特性

- 📁 **多数据源支持**: 本地文件上传、SSH 远程服务器日志、实时日志监控
- 📊 **大文件解析**: 支持 GB 级日志文件，流式读取 + Web Worker 多线程解析
- 🔄 **实时日志**: WebSocket 实时推送 catalina.out 日志
- 🔍 **智能过滤**: 支持日期、日志级别、关键字多维度过滤
- 📋 **上下文查看**: 点击行号查看前后指定行数的内容
- 📋 **一键复制**: 每行日志支持一键复制
- 🔌 **Dashboard 集成**: 支持 3DEXPERIENCE 平台部署

---

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0 或 pnpm >= 8.0.0
- SSH 客户端（远程模式需要）

### 1. 安装依赖

```bash
# 安装前端依赖
pnpm install

# 安装后端依赖
cd server
npm install
cd ..
```

### 2. 配置环境变量

#### 后端配置 (server/.env)

```bash
# 服务端口
LOG_SERVER_PORT=3001

# 数据源: local (本地) 或 ssh (远程)
DATA_SOURCE=ssh

# 本地模式配置
LOG_BASE_PATH=./logs

# SSH 模式配置
SSH_HOST=172.16.31.19
SSH_PORT=22
SSH_USER=webapp
SSH_AUTH_TYPE=password          # password 或 key
SSH_PASSWORD=your_password      # 密码认证时使用
SSH_KEY_PATH=/path/to/id_rsa    # 密钥认证时使用
REMOTE_LOG_PATH=/ds/tomee/space-cas/logs
```

#### 前端配置 (.env.development)

```bash
VITE_LOG_API_URL=http://localhost:3001
```

### 3. 启动服务

#### 方式一：手动分别启动

**启动后端服务：**

```bash
cd server
node server.js
```

**启动前端开发服务器：**

```bash
# 在项目根目录
pnpm dev
```

#### 方式二：使用 concurrently 同时启动（推荐开发环境）

```bash
# 安装 concurrently
npm install -g concurrently

# 同时启动前后端
concurrently "cd server && node server.js" "pnpm dev"
```

### 4. 访问系统

- 前端页面: http://localhost:5173
- 后端 API: http://localhost:3001
- 健康检查: http://localhost:3001/api/health

---

## 服务启停手册

### 一、服务启动

#### 1.1 启动后端服务

**Windows:**

```powershell
# 进入后端目录
cd server

# 启动服务
node server.js

# 或使用 PowerShell 后台启动（不阻塞当前窗口）
Start-Process node -ArgumentList "server.js" -WindowStyle Hidden
```

**Linux/Mac:**

```bash
# 进入后端目录
cd server

# 前台启动
node server.js

# 后台启动
nohup node server.js > server.log 2>&1 &

# 使用 PM2 启动（推荐生产环境）
pm install -g pm2
pm2 start server.js --name log-analysis-server
```

#### 1.2 启动前端服务

**开发环境：**

```bash
# 在项目根目录
pnpm dev
```

**生产环境：**

```bash
# 构建生产包
pnpm build

# 使用 vite preview 预览
pnpm preview

# 或使用 nginx 部署
cp -r dist/* /usr/share/nginx/html/
```

#### 1.3 服务启动验证

```bash
# 检查后端服务是否启动
curl http://localhost:3001/api/health

# 预期返回
{
  "success": true,
  "status": "ok",
  "dataSource": "ssh",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### 二、服务停止

#### 2.1 停止后端服务

**Windows:**

```powershell
# 查找占用 3001 端口的进程
Get-NetTCPConnection -LocalPort 3001

# 停止进程（根据进程 ID）
Stop-Process -Id <进程ID> -Force

# 或使用以下命令一键停止
Get-Process -Id (Get-NetTCPConnection -LocalPort 3001).OwningProcess | Stop-Process -Force
```

**Linux/Mac:**

```bash
# 查找 node 进程
ps aux | grep node

# 停止指定进程
kill <进程ID>

# 或停止占用 3001 端口的进程
kill $(lsof -t -i:3001)

# 使用 PM2 停止
pm2 stop log-analysis-server
pm2 delete log-analysis-server
```

#### 2.2 停止前端服务

**开发环境：**

```bash
# 在运行前端服务的终端中按 Ctrl+C
```

### 三、服务重启

#### 3.1 完整重启流程

```bash
# 1. 停止后端
Get-Process -Id (Get-NetTCPConnection -LocalPort 3001).OwningProcess | Stop-Process -Force

# 2. 重新启动后端
cd server
node server.js

# 3. 刷新前端页面（开发环境）
# 或重新部署前端（生产环境）
```

#### 3.2 使用脚本一键重启

**Windows (restart.bat):**

```batch
@echo off
echo 正在停止服务...
powershell -Command "Get-Process -Id (Get-NetTCPConnection -LocalPort 3001 -ErrorAction SilentlyContinue).OwningProcess -ErrorAction SilentlyContinue | Stop-Process -Force"
timeout /t 2 /nobreak > nul

echo 正在启动后端服务...
start "Log Server" cmd /k "cd server && node server.js"

echo 服务重启完成
echo 后端地址: http://localhost:3001
pause
```

**Linux/Mac (restart.sh):**

```bash
#!/bin/bash

echo "正在停止服务..."
kill $(lsof -t -i:3001) 2>/dev/null
sleep 2

echo "正在启动后端服务..."
cd server
nohup node server.js > server.log 2>&1 &

echo "服务重启完成"
echo "后端地址: http://localhost:3001"
echo "前端地址: http://localhost:5173"
```

### 四、常见问题排查

#### 4.1 端口被占用

**错误信息：**

```
Error: listen EADDRINUSE: address already in use :::3001
```

**解决方案：**

```powershell
# Windows: 查找并停止占用进程
Get-Process -Id (Get-NetTCPConnection -LocalPort 3001).OwningProcess | Stop-Process -Force

# Linux/Mac: 查找并停止占用进程
kill $(lsof -t -i:3001)
```

#### 4.2 SSH 连接失败

**错误信息：**

```
SSH 连接失败: Connection refused
```

**排查步骤：**

1. 检查 SSH 配置是否正确
2. 确认远程服务器 SSH 服务是否启动
3. 检查防火墙设置
4. 验证密钥文件权限（密钥认证时）

```bash
# 测试 SSH 连接
ssh -p 22 user@host

# 检查密钥文件权限（Linux/Mac）
chmod 600 /path/to/id_rsa
```

#### 4.3 前端无法连接后端

**错误信息：**

```
Network Error / CORS error
```

**解决方案：**

1. 确认后端服务已启动
2. 检查前端 .env 配置中的 API 地址
3. 检查后端 CORS 配置

```bash
# 测试后端接口
curl http://localhost:3001/api/health
```

#### 4.4 实时日志无法连接

**错误信息：**

```
WebSocket connection failed
```

**排查步骤：**

1. 确认后端服务已启动
2. 检查防火墙是否允许 WebSocket 连接
3. 查看浏览器控制台错误信息

### 五、生产环境部署

#### 5.1 使用 PM2 管理后端服务

```bash
# 安装 PM2
npm install -g pm2

# 启动服务
cd server
pm2 start server.js --name log-analysis-server

# 查看状态
pm2 status

# 查看日志
pm2 logs log-analysis-server

# 重启服务
pm2 restart log-analysis-server

# 停止服务
pm2 stop log-analysis-server

# 开机自启
pm2 startup
pm2 save
```

#### 5.2 使用 Nginx 部署前端

```nginx
server {
    listen 80;
    server_name your-domain.com;
    root /usr/share/nginx/html/log-analysis;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

#### 5.3 Docker 部署（可选）

**Dockerfile:**

```dockerfile
# 前端构建
FROM node:18-alpine AS frontend
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# 后端服务
FROM node:18-alpine AS backend
WORKDIR /app/server
COPY server/package*.json ./
RUN npm install
COPY server/ ./

# 合并部署
FROM node:18-alpine
WORKDIR /app
COPY --from=frontend /app/dist ./public
COPY --from=backend /app/server ./
EXPOSE 3001
CMD ["node", "server.js"]
```

---

## 开发指南

### 推荐 IDE 设置

[VSCode](https://code.visualstudio.com/) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (并禁用 Vetur)

### 类型支持

TypeScript 默认无法处理 `.vue` 导入的类型信息，因此使用 `vue-tsc` 替代 `tsc` 进行类型检查。编辑器中需要 [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) 来使 TypeScript 语言服务识别 `.vue` 类型。

### 常用命令

```bash
# 开发模式
pnpm dev

# 类型检查
pnpm type-check

# 构建生产包
pnpm build

# 代码检查
pnpm lint

# 样式检查
pnpm lint:stylelint

# 格式化代码
pnpm format
```

---

## 项目结构

```
3DELogAnalysis/
├── src/                        # 前端源码
│   ├── views/                  # 页面视图
│   │   └── HomeView.vue       # 主界面
│   ├── workers/               # Web Worker
│   │   └── log-parser.worker.ts
│   ├── api/                   # API 封装
│   │   └── log-server.ts
│   ├── utils/                 # 工具函数
│   │   └── log-parser.ts
│   └── ...
├── server/                     # 后端服务
│   ├── server.js              # Express 服务端
│   ├── .env                   # 环境配置
│   └── package.json
├── README.md                   # 本文件
└── package.json               # 前端配置
```

---

## 技术文档

详细的技术方案文档请参考：[技术方案文档.md](./技术方案文档.md)

---

## 许可证

MIT License
