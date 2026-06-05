export type LogLevel = 'INFO' | 'DEBUG' | 'ERROR' | 'UNKNOWN';

export interface LogLine {
	lineNumber: number;
	fileName: string;
	date: string;
	level: LogLevel;
	content: string;
}

export interface LogFilters {
	date: string;
	levels: LogLevel[];
	keyword: string;
}

export interface LogParseOptions extends LogFilters {
	fileName: string;
	maxMatchedLineNumbers: number;
	maxCachedLines: number;
}

export interface LogParseResult {
	fileName: string;
	totalLines: number;
	totalMatched: number;
	matchedLineNumbers: number[];
	matchedLineNumbersLimited: boolean;
	lines: LogLine[];
	linesLimited: boolean;
}

export interface LogWorkerProgressMessage {
	type: 'progress';
	processedBytes: number;
	totalBytes: number;
	percent: number;
	totalLines: number;
	totalMatched: number;
}

export interface LogWorkerDoneMessage {
	type: 'done';
	result: LogParseResult;
}

export interface LogWorkerErrorMessage {
	type: 'error';
	message: string;
}

export interface LogWorkerContextMessage {
	type: 'context';
	contextLines: LogLine[];
}

export type LogWorkerMessage = LogWorkerProgressMessage | LogWorkerDoneMessage | LogWorkerErrorMessage | LogWorkerContextMessage;

export const LOG_LEVELS: LogLevel[] = ['INFO', 'DEBUG', 'ERROR'];

export const DEFAULT_MAX_MATCHED_LINE_NUMBERS = 10000;

export const DEFAULT_MAX_CACHED_LINES = 50000;

export function detectLogLevel(content: string): LogLevel {
	const upperContent = content.toUpperCase();
	if (upperContent.indexOf('ERROR') > -1) {
		return 'ERROR';
	}
	if (upperContent.indexOf('DEBUG') > -1) {
		return 'DEBUG';
	}
	if (upperContent.indexOf('INFO') > -1) {
		return 'INFO';
	}
	return 'UNKNOWN';
}

export function extractLogDate(content: string): string {
	const dateMatch = content.match(/\b\d{4}[-/]\d{2}[-/]\d{2}\b/);
	return dateMatch ? dateMatch[0].replace(/\//g, '-') : '';
}

export function extractDateFromFileName(fileName: string): string {
	const dateMatch = fileName.match(/\b\d{4}[-_.]\d{2}[-_.]\d{2}\b/);
	return dateMatch ? dateMatch[0].replace(/[_.]/g, '-') : '';
}

export function escapeHtml(content: string): string {
	return content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function escapeRegExp(content: string): string {
	return content.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightKeyword(content: string, keyword: string): string {
	const escapedContent = escapeHtml(content);
	const trimmedKeyword = keyword.trim();
	if (!trimmedKeyword) {
		return escapedContent;
	}
	const keywordRegExp = new RegExp(escapeRegExp(escapeHtml(trimmedKeyword)), 'gi');
	return escapedContent.replace(keywordRegExp, match => `<mark class="keyword-highlight">${match}</mark>`);
}

export function formatFileSize(size: number): string {
	if (size < 1024) {
		return `${size} B`;
	}
	const units = ['KB', 'MB', 'GB', 'TB'];
	let value = size / 1024;
	let unitIndex = 0;
	while (value >= 1024 && unitIndex < units.length - 1) {
		value /= 1024;
		unitIndex += 1;
	}
	return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function matchesLogFilters(line: LogLine, filters: LogFilters): boolean {
	if (filters.date && line.date !== filters.date) {
		return false;
	}
	if (filters.levels.length > 0 && filters.levels.indexOf(line.level) === -1) {
		return false;
	}
	if (filters.keyword && line.content.toLowerCase().indexOf(filters.keyword.toLowerCase()) === -1) {
		return false;
	}
	return true;
}

export function parseLogLine(content: string, lineNumber: number, fileName: string): LogLine {
	return {
		lineNumber,
		fileName,
		date: extractLogDate(content),
		level: detectLogLevel(content),
		content
	};
}
