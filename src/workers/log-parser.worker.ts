import { DEFAULT_MAX_CACHED_LINES, DEFAULT_MAX_MATCHED_LINE_NUMBERS, matchesLogFilters, parseLogLine } from '@/utils/log-parser';
import type { LogLine, LogParseOptions, LogParseResult, LogWorkerMessage } from '@/utils/log-parser';

interface StartMessage {
	type: 'start';
	file: File;
	options: LogParseOptions;
	chunkSize?: number;
}

interface ProcessChunkMessage {
	type: 'processChunk';
	chunk: string;
	fileName: string;
	options: LogParseOptions;
}

interface FinishMessage {
	type: 'finish';
}

interface GetContextMessage {
	type: 'getContext';
	file: File | null;
	lineNumber: number;
	range: number;
	fileName: string;
	dataSource?: string;
	serverFileName?: string;
}

let cancelled = false;
let serverParseResult: LogParseResult | null = null;
let serverParseOptions: LogParseOptions | null = null;
let serverFileName: string = '';
let serverRemainder: string = '';

const sendMessage = (message: LogWorkerMessage) => {
	self.postMessage(message);
};

const readChunk = async (blob: Blob): Promise<string> => {
	return await blob.text();
};

const createInitialResult = (fileName: string): LogParseResult => ({
	fileName,
	totalLines: 0,
	totalMatched: 0,
	matchedLineNumbers: [],
	matchedLineNumbersLimited: false,
	lines: [],
	linesLimited: false
});

const collectMatchedLine = (result: LogParseResult, line: LogLine, options: LogParseOptions) => {
	result.totalMatched += 1;
	if (result.matchedLineNumbers.length < options.maxMatchedLineNumbers) {
		result.matchedLineNumbers.push(line.lineNumber);
	} else {
		result.matchedLineNumbersLimited = true;
	}
	if (result.lines.length < options.maxCachedLines) {
		result.lines.push(line);
	} else {
		result.linesLimited = true;
	}
};

const parseFile = async (file: File, options: LogParseOptions, chunkSize = 2 * 1024 * 1024) => {
	cancelled = false;
	let offset = 0;
	let remainder = '';
	let lastProgressTime = 0;
	const result = createInitialResult(options.fileName || file.name);
	const parseLine = (content: string) => {
		result.totalLines += 1;
		const line = parseLogLine(content, result.totalLines, options.fileName || file.name);
		if (matchesLogFilters(line, options)) {
			collectMatchedLine(result, line, options);
		}
	};
	while (offset < file.size) {
		if (cancelled) {
			return;
		}
		const chunk = file.slice(offset, Math.min(offset + chunkSize, file.size));
		const text = await readChunk(chunk);
		const mergedText = remainder + text;
		const lines = mergedText.split(/\r?\n/);
		remainder = lines.pop() || '';
		for (const line of lines) {
			parseLine(line);
		}
		offset += chunkSize;
		const now = Date.now();
		if (now - lastProgressTime > 100 || offset >= file.size) {
			lastProgressTime = now;
			sendMessage({
				type: 'progress',
				processedBytes: Math.min(offset, file.size),
				totalBytes: file.size,
				percent: file.size === 0 ? 100 : Math.round((Math.min(offset, file.size) / file.size) * 100),
				totalLines: result.totalLines,
				totalMatched: result.totalMatched
			});
		}
	}
	if (remainder) {
		parseLine(remainder);
	}
	sendMessage({
		type: 'done',
		result
	});
};

// 初始化服务器文件解析
const initServerParse = (fileName: string, options: LogParseOptions) => {
	serverFileName = fileName;
	serverParseOptions = {
		...options,
		maxMatchedLineNumbers: options.maxMatchedLineNumbers || DEFAULT_MAX_MATCHED_LINE_NUMBERS,
		maxCachedLines: options.maxCachedLines || DEFAULT_MAX_CACHED_LINES
	};
	serverParseResult = createInitialResult(fileName);
	serverRemainder = '';
};

// 处理服务器文件数据块
const processServerChunk = (chunk: string) => {
	if (!serverParseResult || !serverParseOptions) {
		throw new Error('Server parse not initialized');
	}

	const mergedText = serverRemainder + chunk;
	const lines = mergedText.split(/\r?\n/);
	serverRemainder = lines.pop() || '';

	for (const lineContent of lines) {
		serverParseResult.totalLines += 1;
		const line = parseLogLine(lineContent, serverParseResult.totalLines, serverFileName);
		if (matchesLogFilters(line, serverParseOptions)) {
			collectMatchedLine(serverParseResult, line, serverParseOptions);
		}
	}
};

// 完成服务器文件解析
const finishServerParse = () => {
	// 如果没有初始化，说明文件为空或没有数据，返回空结果
	if (!serverParseResult) {
		sendMessage({
			type: 'done',
			result: createInitialResult(serverFileName || 'unknown')
		});
		return;
	}

	// 处理最后剩余的内容
	if (serverRemainder) {
		serverParseResult.totalLines += 1;
		const line = parseLogLine(serverRemainder, serverParseResult.totalLines, serverFileName);
		if (serverParseOptions && matchesLogFilters(line, serverParseOptions)) {
			collectMatchedLine(serverParseResult, line, serverParseOptions);
		}
	}

	sendMessage({
		type: 'done',
		result: serverParseResult
	});

	// 重置状态
	serverParseResult = null;
	serverParseOptions = null;
	serverFileName = '';
	serverRemainder = '';
};

// 从服务器获取文件内容
const readServerFileContent = async (fileName: string): Promise<string> => {
	console.log('Reading server file:', fileName);
	const response = await fetch(`http://localhost:3001/api/logs/download?fileName=${encodeURIComponent(fileName)}`);
	console.log('Server response:', response.status);
	if (!response.ok) {
		throw new Error('读取服务器文件失败: ' + response.status);
	}
	const text = await response.text();
	console.log('File content length:', text.length);
	return text;
};

// 获取指定行号的上下文
const getContextLines = async (
	file: File | null,
	targetLineNumber: number,
	range: number,
	fileName: string,
	dataSource?: string,
	serverFileName?: string
) => {
	let content: string;

	if (dataSource === 'server' && serverFileName) {
		// 服务器模式：从服务器获取文件内容
		content = await readServerFileContent(serverFileName);
	} else if (file) {
		// 本地模式：读取文件内容
		content = await file.text();
	} else {
		throw new Error('没有可用的文件');
	}

	const lines = content.split(/\r?\n/);
	console.log('Total lines:', lines.length);
	const minLineNumber = Math.max(1, targetLineNumber - range);
	const maxLineNumber = targetLineNumber + range;
	console.log('Range:', minLineNumber, '-', maxLineNumber);
	const contextLines: LogLine[] = [];

	for (let i = minLineNumber - 1; i < Math.min(lines.length, maxLineNumber); i++) {
		const lineContent = lines[i];
		const lineNumber = i + 1;
		const line = parseLogLine(lineContent, lineNumber, fileName);
		contextLines.push(line);
	}

	console.log('Context lines count:', contextLines.length);
	sendMessage({
		type: 'context',
		contextLines
	});
};

self.onmessage = event => {
	const data = event.data as StartMessage | ProcessChunkMessage | FinishMessage | GetContextMessage | { type: 'cancel' };

	if (data.type === 'cancel') {
		cancelled = true;
		return;
	}

	if (data.type === 'processChunk') {
		try {
			if (!serverParseResult) {
				initServerParse(data.fileName, data.options);
			}
			processServerChunk(data.chunk);
		} catch (error) {
			sendMessage({
				type: 'error',
				message: error instanceof Error ? error.message : '处理数据块失败'
			});
		}
		return;
	}

	if (data.type === 'finish') {
		try {
			finishServerParse();
		} catch (error) {
			sendMessage({
				type: 'error',
				message: error instanceof Error ? error.message : '完成解析失败'
			});
		}
		return;
	}

	if (data.type === 'getContext') {
		getContextLines(data.file, data.lineNumber, data.range, data.fileName, data.dataSource, data.serverFileName).catch(error => {
			sendMessage({
				type: 'error',
				message: error instanceof Error ? error.message : '获取上下文失败'
			});
		});
		return;
	}

	// start 类型
	parseFile(
		data.file,
		{
			...data.options,
			maxMatchedLineNumbers: data.options.maxMatchedLineNumbers || DEFAULT_MAX_MATCHED_LINE_NUMBERS,
			maxCachedLines: data.options.maxCachedLines || DEFAULT_MAX_CACHED_LINES
		},
		data.chunkSize
	).catch(error => {
		sendMessage({
			type: 'error',
			message: error instanceof Error ? error.message : '日志文件解析失败'
		});
	});
};
