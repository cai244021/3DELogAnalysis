# 日志分析后端服务

## 安装依赖

```bash
cd server
npm install
```

## 配置

1. 复制环境变量示例文件：
```bash
cp .env.example .env
```

2. 编辑 `.env` 文件，设置日志目录：
```env
LOG_SERVER_PORT=3001
LOG_BASE_PATH=D:\\logs\\tomcat  # Windows
# LOG_BASE_PATH=/var/log/tomcat  # Linux/Mac
```

## 启动服务

### 开发模式（自动重启）
```bash
npm run dev
```

### 生产模式
```bash
npm start
```

## 接口说明

### 1. 健康检查
```
GET /api/health
```

### 2. 获取日志文件列表
```
GET /api/logs/files
```

返回示例：
```json
{
  "success": true,
  "files": [
    {
      "name": "catalina.2024-01-15.log",
      "size": 1024000,
      "modifyTime": "2024-01-15T10:30:00.000Z",
      "date": "2024-01-15"
    }
  ],
  "total": 1
}
```

### 3. 流式读取日志文件
```
GET /api/logs/read?fileName=catalina.2024-01-15.log&start=0&end=1024
```

参数：
- `fileName`: 文件名（必填）
- `start`: 开始字节位置（可选，默认 0）
- `end`: 结束字节位置（可选，默认文件末尾）

响应头：
- `X-File-Size`: 文件总大小
- `X-Chunk-Start`: 当前块开始位置
- `X-Chunk-End`: 当前块结束位置
- `X-Has-More`: 是否还有更多数据

### 4. 获取文件信息
```
GET /api/logs/info?fileName=catalina.2024-01-15.log
```

### 5. 下载日志文件
```
GET /api/logs/download?fileName=catalina.2024-01-15.log
```

## 安全说明

- 所有文件路径都经过安全检查，防止目录遍历攻击
- 只能访问 `LOG_BASE_PATH` 目录下的文件
- 文件名中的路径分隔符会被过滤
