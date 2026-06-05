import type { LogFile, LogWorkerMessage } from '@/utils/log-parser';

const API_BASE_URL = import.meta.env.VITE_LOG_API_URL || 'http://localhost:3001';

/**
 * 日志服务器 API
 */
export const logServerApi = {
	/**
	 * 获取日志文件列表
	 */
	async getFiles(): Promise<LogFile[]> {
		const response = await fetch(`${API_BASE_URL}/api/logs/files`);
		const data = await response.json();
		if (!data.success) {
			throw new Error(data.error || '获取文件列表失败');
		}
		return data.files;
	},

	/**
	 * 获取文件信息
	 */
	async getFileInfo(fileName: string): Promise<any> {
		const response = await fetch(`${API_BASE_URL}/api/logs/info?fileName=${encodeURIComponent(fileName)}`);
		const data = await response.json();
		if (!data.success) {
			throw new Error(data.error || '获取文件信息失败');
		}
		return data.info;
	},

	/**
	 * 流式读取日志文件
	 * @param fileName 文件名
	 * @param onChunk 每次收到数据块的回调
	 * @param onProgress 进度回调 (0-100)
	 * @param chunkSize 每次读取的字节数
	 */
	async readFileStream(
		fileName: string,
		onChunk: (chunk: string, parsedLines: any[]) => void,
		onProgress?: (progress: number) => void,
		chunkSize = 2 * 1024 * 1024
	): Promise<void> {
		// 首先获取文件信息
		const info = await this.getFileInfo(fileName);
		const totalSize = info.size;
		let currentPosition = 0;
		let remainder = ''; // 用于处理跨块的不完整行

		while (currentPosition < totalSize) {
			const endPosition = Math.min(currentPosition + chunkSize, totalSize);

			const response = await fetch(
				`${API_BASE_URL}/api/logs/read?fileName=${encodeURIComponent(fileName)}&start=${currentPosition}&end=${endPosition}`
			);

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({}));
				throw new Error(errorData.error || `读取失败: ${response.status}`);
			}

			const reader = response.body?.getReader();
			const decoder = new TextDecoder();

			if (!reader) {
				throw new Error('无法读取响应流');
			}

			let chunkData = '';
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				chunkData += decoder.decode(value, { stream: true });
			}

			// 处理数据：将上一个块的剩余部分与当前块合并
			const fullData = remainder + chunkData;

			// 找到最后一个换行符，保留之后的内容作为下一个块的 remainder
			const lastNewlineIndex = fullData.lastIndexOf('\n');
			if (lastNewlineIndex === -1) {
				// 当前块没有完整行，全部保留到 remainder
				remainder = fullData;
			} else {
				// 提取完整行
				const completeLines = fullData.substring(0, lastNewlineIndex);
				remainder = fullData.substring(lastNewlineIndex + 1);

				// 解析行并回调
				const lines = completeLines.split('\n').filter((line) => line.trim());
				const parsedLines = lines.map((content, index) => ({
					lineNumber: 0, // 暂时不计算行号，由 Worker 处理
					content,
					fileName
				}));

				onChunk(completeLines, parsedLines);
			}

			// 更新进度
			currentPosition = endPosition;
			if (onProgress) {
				onProgress(Math.round((currentPosition / totalSize) * 100));
			}

			// 检查是否还有更多数据
			const hasMore = response.headers.get('X-Has-More') === 'true';
			if (!hasMore) break;
		}

		// 处理最后剩余的数据
		if (remainder.trim()) {
			onChunk(remainder, [
				{
					lineNumber: 0,
					content: remainder,
					fileName
				}
			]);
		}

		if (onProgress) {
			onProgress(100);
		}
	},

	/**
	 * 下载日志文件
	 */
	downloadFile(fileName: string): void {
		const url = `${API_BASE_URL}/api/logs/download?fileName=${encodeURIComponent(fileName)}`;
		const link = document.createElement('a');
		link.href = url;
		link.download = fileName;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
	}
};

export default logServerApi;
