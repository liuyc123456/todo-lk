// preload.js (添加配置和对话框 API)
const { contextBridge, ipcRenderer } = require('electron');

// 用于存储各种监听器的引用
let appClosingHandler = null;
let windowMinimizedHandler = null;
let windowRestoredHandler = null;

contextBridge.exposeInMainWorld('electronAPI', {
  loadTasks: () => ipcRenderer.invoke('load-tasks'),
  saveTasks: (tasks) => ipcRenderer.send('save-tasks', tasks),
  copyToClipboard: (content) => ipcRenderer.send('copy-to-clipboard', content),
  finalSaveAndQuit: (tasks) => ipcRenderer.send('final-save-and-quit', tasks),
  exportYearData: (tasks, config) => ipcRenderer.send('export-year-data', tasks, config),
  
  // 新增：分类数据 API
  loadCategories: () => ipcRenderer.invoke('load-categories'),
  saveCategories: (categories) => ipcRenderer.send('save-categories', categories),
  
  // 新增：配置管理 API
  loadConfig: () => ipcRenderer.invoke('load-config'),
  saveConfig: (config) => ipcRenderer.send('save-config', config),
  openDirectoryDialog: () => ipcRenderer.invoke('open-directory-dialog'),
  
  // 窗口最小化和恢复事件监听
  onWindowMinimized: (callback) => {
    if (windowMinimizedHandler) {
      ipcRenderer.removeListener('window-minimized', windowMinimizedHandler);
    }
    windowMinimizedHandler = callback;
    ipcRenderer.on('window-minimized', windowMinimizedHandler);
  },
  
  onWindowRestored: (callback) => {
    if (windowRestoredHandler) {
      ipcRenderer.removeListener('window-restored', windowRestoredHandler);
    }
    windowRestoredHandler = callback;
    ipcRenderer.on('window-restored', windowRestoredHandler);
  },
  
  onAppClosing: (callback) => {
    // 先移除之前的监听器
    if (appClosingHandler) {
      ipcRenderer.removeListener('app-closing', appClosingHandler);
    }
    // 保存新的回调引用
    appClosingHandler = callback;
    // 注册新的监听器
    ipcRenderer.on('app-closing', appClosingHandler);
  },
  
  removeAppClosingListener: () => {
    if (appClosingHandler) {
      ipcRenderer.removeListener('app-closing', appClosingHandler);
      appClosingHandler = null;
    }
  }
});