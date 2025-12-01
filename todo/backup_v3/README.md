# Todo 任务管理工具

## 版本更新

### [v3.0] - 2025-12-01

#### 新增功能
- **删除按钮优化**：将删除按钮从红色圆点改为垃圾桶图标，移除底色，提升视觉体验
- **数量统计修复**：实现智能数量统计，任务末尾带`xn`后缀表示n项任务，否则表示1项任务
- **深色模式支持**：添加深色/浅色主题切换功能，支持系统主题检测和手动切换
- **倒计时显示**：动态显示不同时间段的倒计时消息：
  - 上班前："牛马开工还有：00:00"
  - 工作中：两个下班倒计时（橙色）和午休倒计时（绿色）
  - 下班后："已经无偿加班：00:00"（持续8小时后隐藏）
- **未完成任务自动流转**：当天未完成的任务自动流转到次日

#### 修复问题
- 修复备份数据循环删除失效问题
- 修复日历日期在后台不更新问题
- 修复日报、周报包含未完成任务问题
- 修复深色模式下部分元素仍显示白色的问题

#### 优化改进
- 仅将已完成任务计入日报、周报
- 优化CSS变量管理主题
- 改进备份机制，支持最小化时触发备份
- 优化日历自动刷新机制，减少性能消耗

## 工具功能及逻辑

### 核心功能

#### 1. 任务管理
- **任务添加**：支持添加新任务，自动生成唯一ID
- **任务状态切换**：支持标记任务为完成/未完成
- **任务删除**：使用垃圾桶图标删除任务
- **任务分类**：支持按类别管理任务
- **任务数量统计**：智能解析任务数量，支持`xn`后缀表示多项任务

#### 2. 日历功能
- **今日任务**：显示当天的任务列表
- **日历导航**：支持查看不同日期的任务
- **自动刷新**：后台自动更新日历日期，确保显示正确
- **未完成任务流转**：当天未完成的任务自动流转到次日

#### 3. 数据统计与导出
- **日报功能**：复制当天已完成任务到剪贴板
- **周报功能**：生成每周已完成任务的统计报告
- **年度数据导出**：支持导出全年任务数据

#### 4. 主题管理
- **深色/浅色模式**：支持手动切换主题
- **系统主题检测**：自动适配系统主题设置
- **主题持久化**：保存用户主题偏好到本地存储

#### 5. 备份与恢复
- **自动备份**：最小化时自动触发备份
- **滚动备份**：保留指定天数的备份数据
- **备份管理**：支持手动触发备份和清理旧备份

#### 6. 倒计时功能
- **动态倒计时**：根据当前时间显示不同的倒计时消息
- **多时间段支持**：上班前、工作中、下班后的不同显示
- **视觉反馈**：不同类型的倒计时使用不同颜色区分

### 技术架构

#### 1. 技术栈
- **前端框架**：原生HTML/CSS/JavaScript
- **运行环境**：Electron
- **版本管理**：Git
- **样式管理**：CSS变量
- **数据存储**：本地文件存储

#### 2. 项目结构
```
.
├── index.html          # 主页面结构
├── styles.css          # 样式文件，包含主题变量
├── renderer.js         # 渲染进程逻辑
├── main.js             # 主进程逻辑
├── preload.js          # 预加载脚本，用于进程间通信
├── package.json        # 项目配置和依赖
└── package-lock.json   # 依赖锁定文件
```

#### 3. 核心逻辑

##### 任务数量统计
```javascript
function parseTaskCount(taskText) {
    const match = taskText.match(/x(\d+)$/);
    return match ? parseInt(match[1]) : 1;
}
```

##### 主题管理
```javascript
function initializeTheme() {
    // 检测系统主题
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    // 从本地存储获取用户偏好
    const savedTheme = localStorage.getItem('theme') || systemTheme;
    applyTheme(savedTheme);
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    // 更新主题切换按钮状态
}
```

##### 备份机制
```javascript
function performRollingBackup() {
    const backupDays = parseInt(backupDays) || 5;
    // 执行备份逻辑
    // 清理旧备份
}
```

##### 日历自动刷新
```javascript
function setupCalendarAutoRefresh() {
    // 每分钟检查一次日期
    setInterval(() => {
        const now = new Date();
        const todayStr = formatDate(now);
        if (todayStr !== currentDisplayedDate) {
            // 更新日历显示
        }
    }, 60000);
}
```

##### 倒计时逻辑
```javascript
function startCountdown() {
    setInterval(() => {
        const now = new Date();
        // 计算不同时间段的倒计时
        // 更新DOM显示
    }, 1000);
}
```

## 使用指南

### 基本操作
1. **添加任务**：在输入框中输入任务内容，按Enter键添加
2. **标记完成**：点击任务前的复选框标记为完成
3. **删除任务**：点击任务右侧的垃圾桶图标删除
4. **切换主题**：点击右上角的主题切换按钮
5. **查看日历**：使用日历导航查看不同日期的任务
6. **生成日报**：点击"日报"按钮复制当天已完成任务
7. **生成周报**：点击"周报"按钮生成每周统计报告

### 高级功能
1. **任务数量**：在任务末尾添加`xn`后缀表示多项任务，如"完成项目x3"
2. **主题设置**：支持手动切换主题或跟随系统主题
3. **备份管理**：在设置中配置备份保留天数
4. **年度数据导出**：在设置中导出全年任务数据

## 配置说明

### 备份配置
- **备份保留天数**：默认保留5天的备份数据
- **备份触发时机**：程序启动、最小化时自动触发
- **备份路径**：程序目录下的backup文件夹

### 主题配置
- **主题模式**：支持light、dark两种模式
- **主题切换**：手动切换或跟随系统主题
- **主题持久化**：用户偏好保存到本地存储

## 开发说明

### 开发环境搭建
1. 安装Node.js和npm
2. 克隆仓库：`git clone https://github.com/liuyc123456/todo-lk.git`
3. 安装依赖：`npm install`
4. 启动开发模式：`npm start`

### 构建打包
- 构建Windows版本：`npm run build:win`
- 构建Mac版本：`npm run build:mac`
- 构建Linux版本：`npm run build:linux`

## 许可证

MIT License

## 贡献

欢迎提交Issue和Pull Request！

## 联系方式

如有问题或建议，请通过GitHub Issues反馈。