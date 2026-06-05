require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const { Client } = require('ssh2');

const app = express();
const PORT = process.env.LOG_SERVER_PORT || 3001;

const DATA_SOURCE = process.env.DATA_SOURCE || 'local';
const LOG_BASE_PATH = process.env.LOG_BASE_PATH || path.join(__dirname, 'logs');
const REMOTE_LOG_PATH = process.env.REMOTE_LOG_PATH || '/var/log/tomcat';

const SSH_CONFIG = {
    host: process.env.SSH_HOST,
    port: parseInt(process.env.SSH_PORT) || 22,
    username: process.env.SSH_USER
};

if (process.env.SSH_AUTH_TYPE === 'key') {
    if (process.env.SSH_KEY_PATH && fs.existsSync(process.env.SSH_KEY_PATH)) {
        SSH_CONFIG.privateKey = fs.readFileSync(process.env.SSH_KEY_PATH);
    } else {
        console.warn('警告: SSH 密钥文件不存在');
    }
} else if (process.env.SSH_AUTH_TYPE === 'password') {
    SSH_CONFIG.password = process.env.SSH_PASSWORD;
}

app.use(cors());
app.use(express.json());

console.log('服务启动中...');
console.log('端口:', PORT);
console.log('数据源:', DATA_SOURCE);

function extractDateFromFileName(fileName) {
    const patterns = [
        /(\d{4})[-_]?(\d{2})[-_]?(\d{2})/,
        /(\d{4})(\d{2})(\d{2})/
    ];
    for (const pattern of patterns) {
        const match = fileName.match(pattern);
        if (match) {
            return `${match[1]}-${match[2]}-${match[3]}`;
        }
    }
    return '';
}

function execSSHCommand(command) {
    return new Promise((resolve, reject) => {
        const conn = new Client();
        let stdout = '';
        let stderr = '';

        conn.on('ready', () => {
            conn.exec(command, (err, stream) => {
                if (err) {
                    conn.end();
                    reject(err);
                    return;
                }

                stream.on('close', (code) => {
                    conn.end();
                    if (code !== 0) {
                        reject(new Error('命令执行失败: ' + (stderr || '退出码 ' + code)));
                    } else {
                        resolve(stdout);
                    }
                });
                stream.on('data', (data) => {
                    stdout += data.toString();
                });
                stream.stderr.on('data', (data) => {
                    stderr += data.toString();
                });
            });
        });

        conn.on('error', (err) => {
            reject(new Error('SSH 连接失败: ' + err.message));
        });

        conn.connect(SSH_CONFIG);
    });
}

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        status: 'ok',
        dataSource: DATA_SOURCE,
        timestamp: new Date().toISOString()
    });
});

app.get('/api/logs/files', async (req, res) => {
    try {
        let files = [];

        if (DATA_SOURCE === 'local') {
            files = fs.readdirSync(LOG_BASE_PATH)
                .filter((file) => file.endsWith('.log') || file.endsWith('.txt') || file.endsWith('.out'))
                .map((file) => {
                    const filePath = path.join(LOG_BASE_PATH, file);
                    const stats = fs.statSync(filePath);
                    return {
                        name: file,
                        size: stats.size,
                        modifyTime: stats.mtime,
                        date: extractDateFromFileName(file)
                    };
                })
                .sort((a, b) => b.modifyTime - a.modifyTime);
        } else if (DATA_SOURCE === 'ssh') {
            // 使用 stat 命令获取文件信息（包含时间戳）
            const output = await execSSHCommand('stat -c "%n|%s|%Y" ' + REMOTE_LOG_PATH + '/*.{log,txt,out} 2>/dev/null || echo ""');
            const lines = output.trim().split('\n').filter((line) => line);

            files = lines.map((line) => {
                const parts = line.split('|');
                if (parts.length < 3) return null;

                const fullPath = parts[0];
                const name = fullPath.split('/').pop();
                const size = parseInt(parts[1]) || 0;
                // %Y 返回的是 Unix 时间戳（秒）
                const modifyTime = new Date(parseInt(parts[2]) * 1000);

                return {
                    name: name,
                    size: size,
                    modifyTime: modifyTime,
                    date: extractDateFromFileName(name)
                };
            }).filter(Boolean).sort((a, b) => b.modifyTime - a.modifyTime);
        }

        res.json({
            success: true,
            files: files,
            total: files.length
        });
    } catch (error) {
        console.error('获取文件列表失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.get('/api/logs/read', async (req, res) => {
    try {
        const { fileName, start = 0, end = 1024 } = req.query;
        const startByte = parseInt(start);
        const endByte = parseInt(end);

        if (!fileName) {
            return res.status(400).json({
                success: false,
                error: '缺少文件名参数'
            });
        }

        if (DATA_SOURCE === 'local') {
            const filePath = path.join(LOG_BASE_PATH, fileName);
            if (!fs.existsSync(filePath)) {
                return res.status(404).json({
                    success: false,
                    error: '文件不存在'
                });
            }

            const stream = fs.createReadStream(filePath, {
                start: startByte,
                end: endByte - 1
            });

            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            stream.pipe(res);
        } else if (DATA_SOURCE === 'ssh') {
            const filePath = REMOTE_LOG_PATH + '/' + fileName;
            const command = `head -c ${endByte} "${filePath}"`;
            const content = await execSSHCommand(command);
            const slicedContent = content.slice(startByte);
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.send(slicedContent);
        }
    } catch (error) {
        console.error('读取文件失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.get('/api/logs/info', async (req, res) => {
    try {
        const { fileName } = req.query;

        if (!fileName) {
            return res.status(400).json({
                success: false,
                error: '缺少文件名参数'
            });
        }

        if (DATA_SOURCE === 'local') {
            const filePath = path.join(LOG_BASE_PATH, fileName);
            if (!fs.existsSync(filePath)) {
                return res.status(404).json({
                    success: false,
                    error: '文件不存在'
                });
            }

            const stats = fs.statSync(filePath);
            res.json({
                success: true,
                info: {
                    name: fileName,
                    size: stats.size,
                    modifyTime: stats.mtime,
                    date: extractDateFromFileName(fileName)
                }
            });
        } else if (DATA_SOURCE === 'ssh') {
            const filePath = REMOTE_LOG_PATH + '/' + fileName;
            const output = await execSSHCommand(`stat -c '%s %y' "${filePath}" 2>/dev/null || echo ""`);
            const parts = output.trim().split(' ');
            const size = parseInt(parts[0]) || 0;
            const modifyTime = parts[1] ? new Date(parts[1]) : new Date();

            res.json({
                success: true,
                info: {
                    name: fileName,
                    size: size,
                    modifyTime: modifyTime,
                    date: extractDateFromFileName(fileName)
                }
            });
        }
    } catch (error) {
        console.error('获取文件信息失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.get('/api/logs/download', async (req, res) => {
    try {
        const { fileName } = req.query;

        if (!fileName) {
            return res.status(400).json({
                success: false,
                error: '缺少文件名参数'
            });
        }

        if (DATA_SOURCE === 'local') {
            const filePath = path.join(LOG_BASE_PATH, fileName);
            if (!fs.existsSync(filePath)) {
                return res.status(404).json({
                    success: false,
                    error: '文件不存在'
                });
            }

            res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            fs.createReadStream(filePath).pipe(res);
        } else if (DATA_SOURCE === 'ssh') {
            const filePath = REMOTE_LOG_PATH + '/' + fileName;
            const content = await execSSHCommand(`cat "${filePath}"`);
            res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.send(content);
        }
    } catch (error) {
        console.error('下载文件失败:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

const http = require('http');
const WebSocket = require('ws');

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// 实时日志 WebSocket 连接
wss.on('connection', (ws) => {
    console.log('WebSocket 客户端已连接');
    
    let tailProcess = null;
    let isConnected = true;
    
    ws.on('message', async (message) => {
        try {
            const data = JSON.parse(message);
            
            if (data.type === 'startRealtime') {
                const fileName = data.fileName || 'catalina.out';
                console.log('开始实时日志:', fileName);
                
                if (DATA_SOURCE === 'ssh') {
                    // SSH 模式：使用 tail -f 命令
                    const filePath = REMOTE_LOG_PATH + '/' + fileName;
                    const conn = new Client();
                    
                    conn.on('ready', () => {
                        console.log('SSH 连接成功，开始 tail -f');
                        
                        conn.exec(`tail -f "${filePath}"`, (err, stream) => {
                            if (err) {
                                ws.send(JSON.stringify({ type: 'error', error: err.message }));
                                conn.end();
                                return;
                            }
                            
                            tailProcess = { conn, stream };
                            
                            stream.on('data', (chunk) => {
                                if (isConnected) {
                                    const lines = chunk.toString().split('\n').filter(line => line.trim());
                                    lines.forEach(line => {
                                        ws.send(JSON.stringify({
                                            type: 'log',
                                            line: line,
                                            timestamp: new Date().toISOString()
                                        }));
                                    });
                                }
                            });
                            
                            stream.stderr.on('data', (chunk) => {
                                console.error('tail 错误:', chunk.toString());
                            });
                            
                            stream.on('close', () => {
                                console.log('tail 进程关闭');
                                conn.end();
                            });
                        });
                    });
                    
                    conn.on('error', (err) => {
                        console.error('SSH 连接错误:', err);
                        if (isConnected) {
                            ws.send(JSON.stringify({ type: 'error', error: err.message }));
                        }
                    });
                    
                    conn.connect(SSH_CONFIG);
                } else {
                    // 本地模式
                    const filePath = path.join(LOG_BASE_PATH, fileName);
                    if (!fs.existsSync(filePath)) {
                        ws.send(JSON.stringify({ type: 'error', error: '文件不存在' }));
                        return;
                    }
                    
                    const { spawn } = require('child_process');
                    tailProcess = spawn('tail', ['-f', filePath]);
                    
                    tailProcess.stdout.on('data', (chunk) => {
                        if (isConnected) {
                            const lines = chunk.toString().split('\n').filter(line => line.trim());
                            lines.forEach(line => {
                                ws.send(JSON.stringify({
                                    type: 'log',
                                    line: line,
                                    timestamp: new Date().toISOString()
                                }));
                            });
                        }
                    });
                    
                    tailProcess.stderr.on('data', (chunk) => {
                        console.error('tail 错误:', chunk.toString());
                    });
                    
                    tailProcess.on('close', () => {
                        console.log('tail 进程关闭');
                    });
                }
            } else if (data.type === 'stopRealtime') {
                console.log('停止实时日志');
                if (tailProcess) {
                    if (tailProcess.stream) {
                        tailProcess.stream.close();
                        tailProcess.conn.end();
                    } else {
                        tailProcess.kill();
                    }
                    tailProcess = null;
                }
            }
        } catch (error) {
            console.error('WebSocket 消息处理错误:', error);
            ws.send(JSON.stringify({ type: 'error', error: error.message }));
        }
    });
    
    ws.on('close', () => {
        console.log('WebSocket 客户端已断开');
        isConnected = false;
        if (tailProcess) {
            if (tailProcess.stream) {
                tailProcess.stream.close();
                tailProcess.conn.end();
            } else {
                tailProcess.kill();
            }
            tailProcess = null;
        }
    });
    
    ws.on('error', (error) => {
        console.error('WebSocket 错误:', error);
    });
});

server.listen(PORT, () => {
    console.log('服务已启动，监听端口:', PORT);
    console.log('WebSocket 服务已启动');
});
