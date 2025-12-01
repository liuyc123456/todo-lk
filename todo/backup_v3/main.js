// main.js (修复 Bug 版本 - 完整替换)
const { app, BrowserWindow, ipcMain, clipboard, dialog, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

// --- 全局标志：防止窗口关闭循环 ---
let isQuitting = false; 
let mainWindow = null;
let tray = null;
let isMinimized = false; 

// --- 配置路径 ---
const userDataPath = app.getPath('userData');
const configPath = path.join(userDataPath, 'config.json');
const dataPath = path.join(userDataPath, 'tasks.json');

// 默认配置
const DEFAULT_CONFIG = {
    backupDays: 5,
    backupPath: userDataPath 
};

// --- 配置管理 ---

function loadConfig() {
    try {
        if (fs.existsSync(configPath)) {
            return JSON.parse(fs.readFileSync(configPath, 'utf8'));
        }
        return DEFAULT_CONFIG;
    } catch (error) {
        console.error("Failed to load config:", error);
        return DEFAULT_CONFIG;
    }
}

function saveConfig(config) {
    try {
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    } catch (error) {
        console.error("Failed to save config:", error);
    }
}


// --- 增强备份核心逻辑：每日覆盖和滚动清理 ---

function performRollingBackup(tasks, config) {
    const { backupPath: userBackupPath, backupDays } = config;
    
    // 防御性检查：确保备份路径有效
    if (!userBackupPath || typeof userBackupPath !== 'string') {
        console.error('Invalid backup path:', userBackupPath);
        return; // 跳过备份操作
    }
    
    if (!fs.existsSync(userBackupPath)) {
        fs.mkdirSync(userBackupPath, { recursive: true });
    }
    
    const now = new Date();
    const dateKey = now.getFullYear().toString() + 
                    (now.getMonth() + 1).toString().padStart(2, '0') + 
                    now.getDate().toString().padStart(2, '0');
    
    const todayFileName = `${dateKey}工作数据.json`;
    const todayFilePath = path.join(userBackupPath, todayFileName);
    
    try {
        fs.writeFileSync(todayFilePath, JSON.stringify(tasks, null, 2), 'utf8');
        console.log(`Daily backup saved/overwritten: ${todayFileName}`);
    } catch (error) {
        console.error(`Failed to save daily backup to ${todayFilePath}:`, error);
    }

    const cutoffDate = new Date();
    // 确保backupDays是数字类型，减去备份天数，得到截止日期
    const daysToRetain = parseInt(backupDays) || 5;
    cutoffDate.setDate(now.getDate() - daysToRetain); 
    
    const files = fs.readdirSync(userBackupPath)
                    .filter(f => f.endsWith('工作数据.json'));

    files.forEach(file => {
        const match = file.match(/^(\d{8})工作数据\.json$/);
        if (match) {
            const fileDateStr = match[1];
            // 转换为日期对象，月份减1
            const fileDate = new Date(fileDateStr.substring(0, 4), fileDateStr.substring(4, 6) - 1, fileDateStr.substring(6, 8));

            if (fileDate < cutoffDate) {
                fs.unlinkSync(path.join(userBackupPath, file));
                console.log(`Old backup deleted: ${file}`);
            }
        }
    });
}


// --- IPC 通信和主窗口 ---

// 创建系统托盘
function createTray() {
    // 使用根目录的icon.png作为托盘图标
    const trayIconPath = path.join(__dirname, 'icon.png');
    tray = new Tray(trayIconPath);
    
    // 设置托盘工具提示
    tray.setToolTip('任务管理器');
    
    // 创建托盘右键菜单
    const contextMenu = Menu.buildFromTemplate([
        {
            label: '唤醒窗口',
            click: () => {
                restoreWindow();
            }
        },
        { type: 'separator' },
        {
            label: '退出',
            click: () => {
                // 执行备份后退出
                try {
                    const tasks = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : [];
                    const config = loadConfig();
                    performRollingBackup(tasks, config);
                } catch (error) {
                    console.error('Failed to perform backup on exit:', error);
                }
                isQuitting = true;
                app.quit();
            }
        }
    ]);
    
    tray.setContextMenu(contextMenu);
    
    // 双击托盘图标恢复窗口
    tray.on('double-click', () => {
        restoreWindow();
    });
}

// 恢复窗口
function restoreWindow() {
    if (mainWindow) {
        if (mainWindow.isMinimized()) {
            mainWindow.restore();
        }
        mainWindow.show();
        mainWindow.focus();
        isMinimized = false;
        
        // 通知渲染进程窗口已恢复，可以重新加载资源
        mainWindow.webContents.send('window-restored');
    }
}

// 窗口最小化处理
function minimizeWindow() {
    if (mainWindow) {
        // 执行备份操作
        try {
            const tasks = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : [];
            const config = loadConfig();
            performRollingBackup(tasks, config);
            console.log('Backup performed when minimizing to tray');
        } catch (error) {
            console.error('Failed to perform backup on minimize:', error);
        }
        
        mainWindow.hide();
        isMinimized = true;
        
        // 通知渲染进程窗口已最小化，释放非关键资源
        mainWindow.webContents.send('window-minimized');
    }
}

ipcMain.handle('load-tasks', async () => {
    try {
        if (fs.existsSync(dataPath)) {
            return JSON.parse(fs.readFileSync(dataPath, 'utf8'));
        }
        return [];
    } catch (error) {
        return [];
    }
});

ipcMain.on('save-tasks', (event, tasks) => {
    try {
        fs.writeFileSync(dataPath, JSON.stringify(tasks, null, 2), 'utf8');
    } catch (error) {
        console.error("Failed to save tasks:", error);
    }
});

// 分类数据保存和加载
const categoriesPath = path.join(userDataPath, 'categories.json');

ipcMain.handle('load-categories', async () => {
    try {
        if (fs.existsSync(categoriesPath)) {
            return JSON.parse(fs.readFileSync(categoriesPath, 'utf8'));
        }
        return [];
    } catch (error) {
        return [];
    }
});

ipcMain.on('save-categories', (event, categories) => {
    try {
        fs.writeFileSync(categoriesPath, JSON.stringify(categories, null, 2), 'utf8');
    } catch (error) {
        console.error("Failed to save categories:", error);
    }
});

// 最终保存和退出 (核心修复点)
ipcMain.on('final-save-and-quit', (event, tasks) => {
    // 先设置标志，防止在保存过程中再次触发关闭事件
    if (isQuitting) {
        console.log('Already quitting, ignoring duplicate final-save-and-quit');
        return;
    }
    isQuitting = true;
    
    const config = loadConfig();
    
    // 直接保存文件（不要使用 ipcMain.emit）
    try {
        fs.writeFileSync(dataPath, JSON.stringify(tasks, null, 2), 'utf8');
        console.log('Tasks saved to main file');
    } catch (error) {
        console.error("Failed to save tasks:", error);
    }
    
    // 执行滚动备份
    performRollingBackup(tasks, config); 
    
    // 退出应用
    app.quit();
});

// 年数据导出功能
ipcMain.on('export-year-data', (event, tasks, config) => {
    const { backupPath: userBackupPath } = config;
    
    // 防御性检查：确保备份路径有效
    if (!userBackupPath || typeof userBackupPath !== 'string') {
        console.error('Invalid backup path:', userBackupPath);
        return; // 跳过备份操作
    }
    
    if (!fs.existsSync(userBackupPath)) {
        fs.mkdirSync(userBackupPath, { recursive: true });
    }
    
    const now = new Date();
    const year = now.getFullYear().toString();
    
    const yearFileName = `${year}年度数据.json`;
    const yearFilePath = path.join(userBackupPath, yearFileName);
    
    try {
        fs.writeFileSync(yearFilePath, JSON.stringify(tasks, null, 2), 'utf8');
        console.log(`Yearly data export saved: ${yearFileName}`);
    } catch (error) {
        console.error(`Failed to export yearly data to ${yearFilePath}:`, error);
    }
});

ipcMain.on('copy-to-clipboard', (event, content) => {
    clipboard.writeText(content);
});

ipcMain.handle('load-config', () => loadConfig());
ipcMain.on('save-config', (event, config) => saveConfig(config));

ipcMain.handle('open-directory-dialog', async (event) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ['openDirectory'],
    });
    if (canceled) {
        return '';
    } else {
        return filePaths[0];
    }
});


function createWindow() {
  // 使用根目录的icon.png作为应用图标
  const iconPath = path.join(__dirname, 'icon.png');
  
  mainWindow = new BrowserWindow({
    width: 860,  // 左侧360 + 右侧500
    height: 800,
    resizable: false,  // 禁止调整窗口大小
    center: true,  // 窗口居中显示
    autoHideMenuBar: true,
    backgroundColor: '#f3f3f3',
    show: false,  // 初始不显示窗口，等待内容加载完成后再显示
    icon: iconPath,  // 设置应用图标
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
  });

  mainWindow.loadFile('index.html');
  
  // 等待内容加载完成后再显示窗口，避免白屏
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });
  
  // 窗口最小化事件：隐藏窗口到系统托盘
  mainWindow.on('minimize', (event) => {
    event.preventDefault();
    minimizeWindow();
  });
  
  // 窗口关闭事件：只有当 isQuitting 为 false 时才发送 save 信号
  mainWindow.on('close', (e) => {
    if (!isQuitting) { // 检查是否正在退出
        e.preventDefault(); 
        minimizeWindow(); // 最小化而不是关闭
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  createTray(); // 创建系统托盘

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 应用退出前清理托盘和执行备份
app.on('before-quit', () => {
  isQuitting = true;
  if (tray) {
    tray.destroy();
  }
  
  // 执行最终备份
  try {
    const tasks = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : [];
    const config = loadConfig();
    performRollingBackup(tasks, config);
  } catch (error) {
    console.error('Failed to perform final backup:', error);
  }
});