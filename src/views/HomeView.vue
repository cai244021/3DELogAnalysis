<template>
	<div class="log-analysis">
		<el-card
			shadow="never"
			class="panel-card">
			<template #header>
				<div class="card-header">
					<div>
						<h2>Tomcat 日志分析</h2>
						<span>支持本地文件上传或从服务器读取日志</span>
					</div>
					<el-tag type="success">3DE Widget</el-tag>
				</div>
			</template>

			<!-- 数据源选择 -->
			<el-radio-group
				v-model="dataSource"
				class="data-source">
				<el-radio-button label="realtime">实时日志</el-radio-button>
				<el-radio-button label="server">服务器日志</el-radio-button>
				<el-radio-button label="local">本地上传</el-radio-button>
			</el-radio-group>

			<!-- 本地上传 -->
			<template v-if="dataSource === 'local'">
				<el-upload
					drag
					:auto-upload="false"
					:show-file-list="false"
					accept=".log,.txt,.out"
					:on-change="handleFileChange">
					<el-icon class="upload-icon"><UploadFilled /></el-icon>
					<div class="el-upload__text">
						拖拽 Tomcat 日志文件到此处，或
						<em>点击选择</em>
					</div>
					<template #tip>
						<div class="el-upload__tip">支持 .log、.txt、.out 文件。大文件将使用 Web Worker 分片解析。</div>
					</template>
				</el-upload>
				<div
					v-if="selectedFile"
					class="file-info">
					<el-descriptions
						:column="3"
						border
						size="small">
						<el-descriptions-item label="文件名">{{ selectedFile.name }}</el-descriptions-item>
						<el-descriptions-item label="大小">{{ formatFileSize(selectedFile.size) }}</el-descriptions-item>
						<el-descriptions-item label="修改时间">{{ formatDateTime(selectedFile.lastModified) }}</el-descriptions-item>
					</el-descriptions>
				</div>
			</template>

			<!-- 实时日志 -->
			<template v-else-if="dataSource === 'realtime'">
				<div class="realtime-log-info">
					<el-alert
						title="实时日志模式"
						type="info"
						:closable="false">
						<template #default>
							<div>自动监控服务器 catalina.out 文件，实时显示最新日志内容</div>
						</template>
					</el-alert>
				</div>
			</template>

			<!-- 服务器日志选择 -->
			<template v-else-if="dataSource === 'server'">
				<div class="server-file-select">
					<el-select
						v-model="selectedServerFile"
						placeholder="选择服务器日志文件"
						:loading="loadingServerFiles"
						class="file-select"
						filterable
						clearable
						@change="handleServerFileChange">
						<el-option
							v-for="file in serverFiles"
							:key="file.name"
							:label="`${file.name} (${formatFileSize(file.size)})`"
							:value="file.name">
							<div class="file-option">
								<span class="file-name">{{ file.name }}</span>
								<span class="file-size">{{ formatFileSize(file.size) }}</span>
								<span class="file-date">{{ file.date }}</span>
							</div>
						</el-option>
					</el-select>
					<el-button
						:loading="loadingServerFiles"
						@click="refreshServerFiles">
						<el-icon><Refresh /></el-icon>
					</el-button>
				</div>
				<div
					v-if="selectedServerFileInfo"
					class="file-info">
					<el-descriptions
						:column="3"
						border
						size="small">
						<el-descriptions-item label="文件名">{{ selectedServerFileInfo.name }}</el-descriptions-item>
						<el-descriptions-item label="大小">{{ formatFileSize(selectedServerFileInfo.size) }}</el-descriptions-item>
						<el-descriptions-item label="修改时间">{{ formatDateTime(new Date(selectedServerFileInfo.modifyTime).getTime()) }}</el-descriptions-item>
					</el-descriptions>
				</div>
			</template>
		</el-card>

		<el-card
			v-if="dataSource !== 'realtime'"
			shadow="never"
			class="panel-card">
			<el-form
				:model="filters"
				label-width="80px"
				class="filter-form">
				<el-row :gutter="12">
					<el-col
						:xs="24"
						:sm="12"
						:md="6">
						<el-form-item label="日期">
							<el-date-picker
								v-model="filters.date"
								type="date"
								value-format="YYYY-MM-DD"
								placeholder="选择日期"
								clearable />
						</el-form-item>
					</el-col>
					<el-col
						:xs="24"
						:sm="12"
						:md="8">
						<el-form-item label="类型">
							<el-checkbox-group v-model="filters.levels">
								<el-checkbox-button
									v-for="level in LOG_LEVELS"
									:key="level"
									:label="level" />
							</el-checkbox-group>
						</el-form-item>
					</el-col>
					<el-col
						:xs="24"
						:sm="12"
						:md="6">
						<el-form-item label="关键字">
							<el-input
								v-model="filters.keyword"
								clearable
								placeholder="输入关键字"
								@keyup.enter="startParse" />
						</el-form-item>
					</el-col>
					<el-col
						:xs="24"
						:sm="12"
						:md="4">
						<el-form-item label-width="0">
							<el-button
								type="primary"
								:disabled="(dataSource === 'local' ? !selectedFile : !selectedServerFile) || parsing"
								@click="startParse">
								开始分析
							</el-button>
							<el-button
								v-if="parsing"
								type="danger"
								plain
								@click="cancelParse">
								取消
							</el-button>
						</el-form-item>
					</el-col>
				</el-row>
			</el-form>
			<el-divider />
			<el-form
				:model="contextQuery"
				label-width="100px"
				class="filter-form">
				<el-row :gutter="12">
					<el-col
						:xs="24"
						:sm="8"
						:md="6">
						<el-form-item label="上下文行号">
							<el-input-number
								v-model="contextQuery.lineNumber"
								:min="1"
								:controls="false"
								placeholder="输入行号" />
						</el-form-item>
					</el-col>
					<el-col
						:xs="24"
						:sm="8"
						:md="6">
						<el-form-item label="前后范围">
							<el-input-number
								v-model="contextQuery.range"
								:min="0"
								:max="100"
								placeholder="前后行数" />
						</el-form-item>
					</el-col>
					<el-col
						:xs="24"
						:sm="8"
						:md="6">
						<el-form-item label-width="0">
							<el-button
								:disabled="result.lines.length === 0"
								@click="showContext">
								查看上下文
							</el-button>
							<el-button
								:disabled="contextLines.length === 0"
								@click="clearContext">
								清空
							</el-button>
						</el-form-item>
					</el-col>
				</el-row>
			</el-form>
			<el-progress
				v-if="parsing || progress.percent > 0"
				:percentage="progress.percent"
				:status="progress.percent === 100 ? 'success' : undefined" />
		</el-card>

		<!-- 实时日志显示区域 -->
		<el-card
			v-if="dataSource === 'realtime'"
			shadow="never"
			class="panel-card realtime-log-panel">
			<template #header>
				<div class="realtime-header">
					<span>实时日志 (catalina.out)</span>
					<div class="realtime-controls">
						<el-tag
							:type="realtimeConnected ? 'success' : 'danger'"
							size="small">
							{{ realtimeConnected ? '已连接' : '未连接' }}
						</el-tag>
						<el-button
							:type="realtimeConnected ? 'danger' : 'primary'"
							size="small"
							@click="toggleRealtime">
							{{ realtimeConnected ? '停止' : '开始' }}
						</el-button>
						<el-button
							size="small"
							@click="clearRealtimeLogs">
							清空
						</el-button>
					</div>
				</div>
			</template>
			<div
				ref="realtimeLogContainer"
				class="realtime-log-container">
				<div
					v-for="(log, index) in realtimeLogs"
					:key="index"
					class="realtime-log-line">
					<span class="log-timestamp">{{ formatTime(log.timestamp) }}</span>
					<span class="log-content">{{ log.line }}</span>
				</div>
				<div
					v-if="realtimeLogs.length === 0"
					class="realtime-empty">
					点击"开始"按钮开始实时查看日志
				</div>
			</div>
		</el-card>

		<el-card
			v-if="dataSource !== 'realtime'"
			shadow="never"
			class="panel-card">
			<div class="summary">
				<el-statistic
					title="总行数"
					:value="result.totalLines" />
				<el-statistic
					title="命中数"
					:value="result.totalMatched" />
				<el-statistic
					title="已缓存结果"
					:value="result.lines.length" />
			</div>
			<el-alert
				v-if="result.matchedLineNumbersLimited || result.linesLimited"
				type="warning"
				show-icon
				:closable="false"
				title="命中结果较多，已限制行号或日志缓存数量，请缩小日期、类型或关键字条件。" />
			<div class="line-numbers">
				<el-button
					v-if="selectedLineNumber !== null"
					type="primary"
					link
					size="small"
					@click="clearLineFilter">
					显示全部
				</el-button>
				<span>命中行号：</span>
				<el-tag
					v-for="lineNumber in visibleLineNumbers"
					:key="lineNumber"
					size="small"
					class="line-number-tag"
					:type="selectedLineNumber === lineNumber ? 'primary' : 'info'"
					@click="openContextFromLine(lineNumber)">
					{{ lineNumber }}
				</el-tag>
				<span
					v-if="result.matchedLineNumbers.length === 0"
					class="empty-text">
					暂无
				</span>
			</div>
			<el-table
				:data="pagedLines"
				border
				stripe
				:height="selectedLineNumber !== null ? 80 : 460"
				class="log-table">
				<el-table-column
					prop="lineNumber"
					label="行号"
					width="90" />
				<el-table-column
					prop="fileName"
					label="文件"
					width="180"
					show-overflow-tooltip />
				<el-table-column
					prop="date"
					label="日期"
					width="120" />
				<el-table-column
					label="类型"
					width="100">
					<template #default="{ row }">
						<el-tag
							:type="getLevelTagType(row.level)"
							effect="dark">
							{{ row.level }}
						</el-tag>
					</template>
				</el-table-column>
				<el-table-column
					prop="content"
					label="内容"
					min-width="520"
					show-overflow-tooltip>
					<template #default="{ row }">
						<div class="content-cell">
							<span
								class="content-text"
								v-html="getHighlightedContent(row.content)" />
							<el-button
								class="copy-btn"
								type="primary"
								link
								size="small"
								@click.stop="copyContent(row.content)">
								<el-icon><DocumentCopy /></el-icon>
							</el-button>
						</div>
					</template>
				</el-table-column>
			</el-table>
			<div
				v-if="selectedLineNumber === null"
				class="pagination-wrap">
				<el-pagination
					v-model:current-page="pagination.page"
					v-model:page-size="pagination.pageSize"
					:page-sizes="[50, 100, 200, 500]"
					layout="total, sizes, prev, pager, next, jumper"
					:total="filteredLines.length" />
			</div>
		</el-card>

		<el-card
			v-if="contextLines.length > 0 && dataSource !== 'realtime'"
			shadow="never"
			class="panel-card">
			<template #header>
				<div class="card-header">
					<div>
						<h2>行号 {{ contextQuery.lineNumber }} 附近上下文</h2>
						<span>
							显示行号 {{ Math.max(1, contextQuery.lineNumber - contextQuery.range) }} - {{ contextQuery.lineNumber + contextQuery.range }} 的内容
						</span>
					</div>
					<el-tag>前后 {{ contextQuery.range }} 行</el-tag>
				</div>
			</template>
			<el-table
				:data="contextLines"
				border
				stripe
				max-height="360">
				<el-table-column
					prop="lineNumber"
					label="行号"
					width="90" />
				<el-table-column
					label="类型"
					width="100">
					<template #default="{ row }">
						<el-tag
							:type="getLevelTagType(row.level)"
							effect="dark">
							{{ row.level }}
						</el-tag>
					</template>
				</el-table-column>
				<el-table-column
					prop="content"
					label="内容"
					min-width="520"
					show-overflow-tooltip>
					<template #default="{ row }">
						<div class="content-cell">
							<span
								class="content-text"
								v-html="getHighlightedContent(row.content)" />
							<el-button
								class="copy-btn"
								type="primary"
								link
								size="small"
								@click.stop="copyContent(row.content)">
								<el-icon><DocumentCopy /></el-icon>
							</el-button>
						</div>
					</template>
				</el-table-column>
			</el-table>
		</el-card>
	</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, reactive, ref, nextTick } from 'vue';
import { ElMessage, type UploadFile } from 'element-plus';
import { UploadFilled, DocumentCopy, Refresh } from '@element-plus/icons-vue';
import { logServerApi } from '@/api/log-server';
import {
	DEFAULT_MAX_CACHED_LINES,
	DEFAULT_MAX_MATCHED_LINE_NUMBERS,
	extractDateFromFileName,
	formatFileSize,
	highlightKeyword,
	LOG_LEVELS
} from '@/utils/log-parser';
import type { LogLevel, LogLine, LogParseResult, LogWorkerMessage } from '@/utils/log-parser';

const selectedFile = ref<File>();
const worker = ref<Worker>();
const parsing = ref(false);
const dataSource = ref<'local' | 'server' | 'realtime'>('realtime');
const serverFiles = ref<any[]>([]);
const selectedServerFile = ref<string>('');
const selectedServerFileInfo = ref<any>(null);
const loadingServerFiles = ref(false);
const filters = reactive({
	date: '',
	levels: [] as LogLevel[],
	keyword: ''
});
const progress = reactive({
	percent: 0,
	processedBytes: 0,
	totalBytes: 0
});
const pagination = reactive({
	page: 1,
	pageSize: 100
});
const contextQuery = reactive({
	lineNumber: 1,
	range: 5
});
const contextLines = ref<LogLine[]>([]);
const result = reactive<LogParseResult>({
	fileName: '',
	totalLines: 0,
	totalMatched: 0,
	matchedLineNumbers: [],
	matchedLineNumbersLimited: false,
	lines: [],
	linesLimited: false
});

// 实时日志相关
const realtimeLogs = ref<{ line: string; timestamp: string }[]>([]);
const realtimeConnected = ref(false);
const realtimeWs = ref<WebSocket | null>(null);
const realtimeLogContainer = ref<HTMLElement | null>(null);
const MAX_REALTIME_LOGS = 1000; // 最多保留1000条实时日志

const selectedLineNumber = ref<number | null>(null);

const visibleLineNumbers = computed(() => result.matchedLineNumbers.slice(0, 200));

const filteredLines = computed(() => {
	if (selectedLineNumber.value === null) {
		return result.lines;
	}
	return result.lines.filter(line => line.lineNumber === selectedLineNumber.value);
});

const pagedLines = computed(() => {
	const start = (pagination.page - 1) * pagination.pageSize;
	return filteredLines.value.slice(start, start + pagination.pageSize);
});

const resetResult = () => {
	result.fileName = selectedFile.value?.name || '';
	result.totalLines = 0;
	result.totalMatched = 0;
	result.matchedLineNumbers = [];
	result.matchedLineNumbersLimited = false;
	result.lines = [];
	result.linesLimited = false;
	pagination.page = 1;
	contextLines.value = [];
	selectedLineNumber.value = null;
};

const handleFileChange = (uploadFile: UploadFile) => {
	if (!uploadFile.raw) {
		return;
	}
	selectedFile.value = uploadFile.raw;
	const fileDate = extractDateFromFileName(uploadFile.raw.name);
	if (fileDate) {
		filters.date = fileDate;
		ElMessage.success(`已从文件名识别日期：${fileDate}`);
	}
	progress.percent = 0;
	progress.processedBytes = 0;
	progress.totalBytes = uploadFile.raw.size;
	resetResult();
};

// 服务器文件相关方法
const refreshServerFiles = async () => {
	loadingServerFiles.value = true;
	try {
		serverFiles.value = await logServerApi.getFiles();
		ElMessage.success(`已加载 ${serverFiles.value.length} 个日志文件`);
	} catch (error: any) {
		ElMessage.error(`获取服务器文件列表失败: ${error.message}`);
	} finally {
		loadingServerFiles.value = false;
	}
};

const handleServerFileChange = (fileName: string) => {
	const fileInfo = serverFiles.value.find(f => f.name === fileName);
	if (fileInfo) {
		selectedServerFileInfo.value = fileInfo;
		const fileDate = extractDateFromFileName(fileInfo.name);
		if (fileDate) {
			filters.date = fileDate;
			ElMessage.success(`已从文件名识别日期：${fileDate}`);
		}
		resetResult();
	}
};

// 组件挂载时加载服务器文件列表
onMounted(() => {
	refreshServerFiles();
});

const terminateWorker = () => {
	if (worker.value) {
		worker.value.terminate();
		worker.value = undefined;
	}
};

const cancelParse = () => {
	worker.value?.postMessage({ type: 'cancel' });
	terminateWorker();
	parsing.value = false;
	ElMessage.info('已取消日志分析');
};

const startParse = async () => {
	if (dataSource.value === 'local') {
		// 本地文件解析
		if (!selectedFile.value) {
			ElMessage.warning('请先选择日志文件');
			return;
		}
		terminateWorker();
		resetResult();
		parsing.value = true;
		progress.percent = 0;
		progress.processedBytes = 0;
		progress.totalBytes = selectedFile.value.size;
		const parserWorker = new Worker(new URL('../workers/log-parser.worker.ts', import.meta.url), { type: 'module' });
		worker.value = parserWorker;
		parserWorker.onmessage = event => {
			const message = event.data as LogWorkerMessage;
			if (message.type === 'progress') {
				progress.percent = message.percent;
				progress.processedBytes = message.processedBytes;
				progress.totalBytes = message.totalBytes;
				result.totalLines = message.totalLines;
				result.totalMatched = message.totalMatched;
				return;
			}
			if (message.type === 'done') {
				Object.assign(result, message.result);
				progress.percent = 100;
				parsing.value = false;
				terminateWorker();
				ElMessage.success('日志分析完成');
				return;
			}
			parsing.value = false;
			terminateWorker();
			ElMessage.error(message.message);
		};
		parserWorker.onerror = error => {
			parsing.value = false;
			terminateWorker();
			ElMessage.error(error.message || '日志分析 Worker 执行失败');
		};
		parserWorker.postMessage({
			type: 'start',
			file: selectedFile.value,
			options: {
				fileName: selectedFile.value.name,
				date: filters.date,
				levels: [...filters.levels],
				keyword: filters.keyword.trim(),
				maxMatchedLineNumbers: DEFAULT_MAX_MATCHED_LINE_NUMBERS,
				maxCachedLines: DEFAULT_MAX_CACHED_LINES
			},
			chunkSize: 2 * 1024 * 1024
		});
	} else {
		// 服务器文件解析
		if (!selectedServerFile.value) {
			ElMessage.warning('请先选择服务器日志文件');
			return;
		}
		terminateWorker();
		resetResult();
		parsing.value = true;
		progress.percent = 0;
		progress.processedBytes = 0;
		progress.totalBytes = selectedServerFileInfo.value?.size || 0;
		result.fileName = selectedServerFile.value;

		const parserWorker = new Worker(new URL('../workers/log-parser.worker.ts', import.meta.url), { type: 'module' });
		worker.value = parserWorker;

		let totalLines = 0;
		let totalMatched = 0;
		const lines: LogLine[] = [];
		const matchedLineNumbers: number[] = [];

		parserWorker.onmessage = event => {
			const message = event.data as LogWorkerMessage;
			if (message.type === 'progress') {
				// 服务器文件不通过 Worker 报告进度
				return;
			}
			if (message.type === 'done') {
				Object.assign(result, message.result);
				progress.percent = 100;
				parsing.value = false;
				terminateWorker();
				ElMessage.success('日志分析完成');
				return;
			}
			parsing.value = false;
			terminateWorker();
			ElMessage.error(message.message);
		};

		parserWorker.onerror = error => {
			parsing.value = false;
			terminateWorker();
			ElMessage.error(error.message || '日志分析 Worker 执行失败');
		};

		try {
			// 流式读取服务器文件
			await logServerApi.readFileStream(
				selectedServerFile.value,
				(chunk, parsedLines) => {
					// 发送数据块给 Worker 处理
					parserWorker.postMessage({
						type: 'processChunk',
						chunk,
						fileName: selectedServerFile.value,
						options: {
							fileName: selectedServerFile.value,
							date: filters.date,
							levels: [...filters.levels],
							keyword: filters.keyword.trim(),
							maxMatchedLineNumbers: DEFAULT_MAX_MATCHED_LINE_NUMBERS,
							maxCachedLines: DEFAULT_MAX_CACHED_LINES
						}
					});
				},
				percent => {
					progress.percent = percent;
				},
				2 * 1024 * 1024 // 2MB 分块
			);

			// 通知 Worker 处理完成
			parserWorker.postMessage({ type: 'finish' });
		} catch (error: any) {
			parsing.value = false;
			terminateWorker();
			ElMessage.error(`读取服务器文件失败: ${error.message}`);
		}
	}
};

const contextWorker = ref<Worker>();

const showContext = () => {
	const lineNumber = Number(contextQuery.lineNumber);
	const range = Number(contextQuery.range);
	if (!lineNumber || lineNumber < 1) {
		ElMessage.warning('请输入有效行号');
		return;
	}
	if (dataSource.value === 'local' && !selectedFile.value) {
		ElMessage.warning('请先选择日志文件');
		return;
	}
	if (dataSource.value === 'server' && !selectedServerFile.value) {
		ElMessage.warning('请先选择服务器日志文件');
		return;
	}

	// 终止之前的上下文 worker
	if (contextWorker.value) {
		contextWorker.value.terminate();
	}

	// 创建新的 worker 来获取上下文
	const worker = new Worker(new URL('../workers/log-parser.worker.ts', import.meta.url), { type: 'module' });
	contextWorker.value = worker;

	worker.onmessage = event => {
		const message = event.data as LogWorkerMessage;
		console.log('Worker message:', message);
		if (message.type === 'context') {
			contextLines.value = message.contextLines || [];
			console.log('Context lines:', contextLines.value);
			console.log('Context lines length:', contextLines.value.length);
			if (contextLines.value.length === 0) {
				ElMessage.warning('未找到该行号附近的日志');
			} else {
				ElMessage.success(`成功获取 ${contextLines.value.length} 行上下文`);
			}
			worker.terminate();
			contextWorker.value = undefined;
		} else if (message.type === 'error') {
			ElMessage.error(message.message);
			worker.terminate();
			contextWorker.value = undefined;
		}
	};

	worker.onerror = error => {
		ElMessage.error(error.message || '获取上下文失败');
		worker.terminate();
		contextWorker.value = undefined;
	};

	worker.postMessage({
		type: 'getContext',
		file: dataSource.value === 'local' ? selectedFile.value : null,
		lineNumber: lineNumber,
		range: range,
		fileName: result.fileName,
		dataSource: dataSource.value,
		serverFileName: dataSource.value === 'server' ? selectedServerFile.value : null
	});
};

const clearContext = () => {
	contextLines.value = [];
	if (contextWorker.value) {
		contextWorker.value.terminate();
		contextWorker.value = undefined;
	}
};

const clearLineFilter = () => {
	selectedLineNumber.value = null;
	pagination.page = 1;
	clearContext();
};

const openContextFromLine = (lineNumber: number) => {
	selectedLineNumber.value = lineNumber;
	pagination.page = 1;
	// 同时显示上下文
	contextQuery.lineNumber = lineNumber;
	showContext();
};

const getHighlightedContent = (content: string) => {
	return highlightKeyword(content, filters.keyword);
};

const formatDateTime = (time: number) => {
	return new Date(time).toLocaleString();
};

const getLevelTagType = (level: LogLevel) => {
	if (level === 'ERROR') {
		return 'danger';
	}
	if (level === 'DEBUG') {
		return 'warning';
	}
	if (level === 'INFO') {
		return 'success';
	}
	return 'info';
};

const copyContent = async (content: string) => {
	try {
		await navigator.clipboard.writeText(content);
		ElMessage.success('内容已复制到剪贴板');
	} catch (err) {
		// 降级方案：使用 textarea 复制
		const textarea = document.createElement('textarea');
		textarea.value = content;
		textarea.style.position = 'fixed';
		textarea.style.opacity = '0';
		document.body.appendChild(textarea);
		textarea.select();
		try {
			document.execCommand('copy');
			ElMessage.success('内容已复制到剪贴板');
		} catch (e) {
			ElMessage.error('复制失败，请手动复制');
		}
		document.body.removeChild(textarea);
	}
};

// 实时日志方法
const toggleRealtime = () => {
	if (realtimeConnected.value) {
		stopRealtime();
	} else {
		startRealtime();
	}
};

const startRealtime = () => {
	const wsUrl = `ws://${window.location.hostname}:3001`;
	console.log('连接 WebSocket:', wsUrl);

	const ws = new WebSocket(wsUrl);

	ws.onopen = () => {
		console.log('WebSocket 已连接');
		realtimeConnected.value = true;
		ElMessage.success('实时日志连接成功');

		// 发送开始实时日志命令
		ws.send(
			JSON.stringify({
				type: 'startRealtime',
				fileName: 'catalina.out'
			})
		);
	};

	ws.onmessage = event => {
		try {
			const data = JSON.parse(event.data);

			if (data.type === 'log') {
				realtimeLogs.value.push({
					line: data.line,
					timestamp: data.timestamp
				});

				// 限制日志数量
				if (realtimeLogs.value.length > MAX_REALTIME_LOGS) {
					realtimeLogs.value = realtimeLogs.value.slice(-MAX_REALTIME_LOGS);
				}

				// 自动滚动到底部
				nextTick(() => {
					if (realtimeLogContainer.value) {
						realtimeLogContainer.value.scrollTop = realtimeLogContainer.value.scrollHeight;
					}
				});
			} else if (data.type === 'error') {
				ElMessage.error('实时日志错误: ' + data.error);
				stopRealtime();
			}
		} catch (error) {
			console.error('解析 WebSocket 消息失败:', error);
		}
	};

	ws.onclose = () => {
		console.log('WebSocket 已关闭');
		realtimeConnected.value = false;
		realtimeWs.value = null;
	};

	ws.onerror = error => {
		console.error('WebSocket 错误:', error);
		ElMessage.error('实时日志连接失败');
		realtimeConnected.value = false;
	};

	realtimeWs.value = ws;
};

const stopRealtime = () => {
	if (realtimeWs.value) {
		// 发送停止命令
		if (realtimeWs.value.readyState === WebSocket.OPEN) {
			realtimeWs.value.send(JSON.stringify({ type: 'stopRealtime' }));
		}
		realtimeWs.value.close();
		realtimeWs.value = null;
	}
	realtimeConnected.value = false;
	ElMessage.info('实时日志已停止');
};

const clearRealtimeLogs = () => {
	realtimeLogs.value = [];
};

const formatTime = (timestamp: string) => {
	const date = new Date(timestamp);
	return date.toLocaleTimeString();
};

// 组件卸载时清理
onUnmounted(() => {
	stopRealtime();
});
</script>

<style lang="scss" scoped>
.log-analysis {
	min-height: 100vh;
	padding: 16px;
	background: #f5f7fb;
}

.panel-card {
	margin-bottom: 14px;
	border-radius: 12px;
}

.card-header {
	display: flex;
	align-items: center;
	justify-content: space-between;

	h2 {
		margin: 0 0 6px;
		font-size: 20px;
	}

	span {
		color: #667085;
	}
}

.upload-icon {
	font-size: 42px;
	color: #409eff;
}

.file-info {
	margin-top: 14px;
}

.filter-form {
	:deep(.el-form-item) {
		margin-bottom: 0;
	}
}

.summary {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 12px;
	margin-bottom: 12px;
}

.line-numbers {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	align-items: center;
	margin: 12px 0;
}

.line-number-tag {
	cursor: pointer;
	transition: all 0.2s;

	&:hover {
		transform: scale(1.1);
	}
}

.empty-text {
	color: #98a2b3;
}

.log-table {
	width: 100%;
}

.pagination-wrap {
	display: flex;
	justify-content: flex-end;
	margin-top: 12px;
}

:deep(.keyword-highlight) {
	padding: 0 2px;
	color: #7a2e0e;
	background: #ffe58f;
	border-radius: 3px;
}

.content-cell {
	display: flex;
	align-items: flex-start;
	gap: 8px;

	.content-text {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.copy-btn {
		flex-shrink: 0;
		opacity: 0;
		transition: opacity 0.2s;
		padding: 4px;
		min-height: auto;
	}

	&:hover .copy-btn {
		opacity: 1;
	}
}

// 实时日志样式
.realtime-log-panel {
	:deep(.el-card__header) {
		padding: 12px 16px;
	}

	:deep(.el-card__body) {
		padding: 0;
	}
}

.realtime-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 500;
}

.realtime-controls {
	display: flex;
	align-items: center;
	gap: 8px;
}

.realtime-log-container {
	height: calc(100vh - 280px);
	min-height: 500px;
	overflow-y: auto;
	padding: 12px 16px;
	background: #1e1e1e;
	font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
	font-size: 13px;
	line-height: 1.5;
}

.realtime-log-line {
	display: flex;
	gap: 12px;
	padding: 2px 0;
	color: #d4d4d4;
	white-space: pre-wrap;
	word-break: break-all;

	&:hover {
		background: #2d2d2d;
	}
}

.log-timestamp {
	color: #858585;
	flex-shrink: 0;
	font-size: 12px;
}

.log-content {
	flex: 1;
	color: #d4d4d4;
}

.realtime-empty {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 100%;
	color: #666;
	font-size: 14px;
}

:deep(.el-table__row:hover) .copy-btn {
	opacity: 1;
}

.data-source-select {
	margin-bottom: 20px;
}

.server-file-select {
	display: flex;
	gap: 12px;
	align-items: center;

	.file-select {
		flex: 1;
	}
}

.file-option {
	display: flex;
	align-items: center;
	gap: 12px;

	.file-name {
		flex: 1;
		font-weight: 500;
	}

	.file-size {
		color: #667085;
		font-size: 12px;
	}

	.file-date {
		color: #409eff;
		font-size: 12px;
	}
}
</style>
