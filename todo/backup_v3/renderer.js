// 窗口最小化和恢复时的资源管理
let isMinimized = false;
let isResourcesReleased = false;
let savedTasksData = [];
let savedCategories = [];
let savedConfig = {};

// 监听窗口最小化事件
window.electronAPI.onWindowMinimized(() => {
    console.log('窗口已最小化，释放非关键资源');
    isMinimized = true;
    
    // 保存当前数据
    savedTasksData = tasksData;
    savedCategories = [...categories];
    savedConfig = {...config};
    
    // 清空任务数据，释放内存
    tasksData = [];
    categories = [];
    
    // 隐藏日历和任务列表
    const calendarContainer = document.getElementById('calendar-container');
    const tasksList = document.getElementById('tasks-list');
    const dashboard = document.getElementById('dashboard');
    
    if (calendarContainer) calendarContainer.style.display = 'none';
    if (tasksList) tasksList.style.display = 'none';
    if (dashboard) dashboard.style.display = 'none';
    
    // 标记资源已释放
    isResourcesReleased = true;
});

// 监听窗口恢复事件
window.electronAPI.onWindowRestored(() => {
    console.log('窗口已恢复，重新加载资源');
    isMinimized = false;
    
    // 如果资源已释放，则重新加载数据
    if (isResourcesReleased) {
        // 恢复数据
        tasksData = savedTasksData;
        categories = savedCategories;
        config = savedConfig;
        
        // 重新渲染界面
        renderCalendar();
        renderDailyTasks(currentSelectedDate);
        renderDashboardData();
        
        // 显示所有容器
        const calendarContainer = document.getElementById('calendar-container');
        const tasksList = document.getElementById('tasks-list');
        const dashboard = document.getElementById('dashboard');
        
        if (calendarContainer) calendarContainer.style.display = 'block';
        if (tasksList) tasksList.style.display = 'block';
        if (dashboard) dashboard.style.display = 'block';
        
        // 标记资源已恢复
        isResourcesReleased = false;
    }
});

// Chart.js 已通过 CDN 在 HTML 中引入，无需 require
// 辅助函数：计算两个字符串的相似度得分 (简化版：检查是否包含)
function getSimilarityScore(str1, str2) {
    if (str1.length < 3) return 0; // 长度小于3时不触发提示

    const lowerStr1 = str1.toLowerCase().trim();
    const lowerStr2 = str2.toLowerCase().trim();

    if (lowerStr2.includes(lowerStr1)) {
        // 如果长字符串包含短字符串，给予高分
        return lowerStr1.length * 2;
    }

    // 如果没有任何包含关系，返回0
    return 0;
}

// 辅助函数：解析任务名称中的数量
function parseTaskCount(taskName) {
    // 匹配任务名称末尾的 xn 格式（如 "任务名称x5"）
    const match = taskName.match(/(x\d+)$/);
    if (match) {
        // 提取数字部分并转换为整数
        return parseInt(match[0].substring(1));
    }
    // 没有数量后缀，默认1项任务
    return 1;
}
// 帮助函数：格式化日期为 YYYY-MM-DD，用于数据键
const formatDateKey = (d) => `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;

// 1. 模拟数据存储和读写 (在实际应用中，这里会使用 fs 模块读写 tasks.json)

// 获取实时今天日期的函数
function getToday() {
    return new Date();
}

// 获取实时昨天日期的函数
function getYesterday() {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday;
}

// 获取实时明天日期的函数
function getTomorrow() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow;
}

// 当前显示的月份（用于月份切换）
let currentDisplayMonth = new Date();
currentDisplayMonth.setDate(1);

// 当前选中的日期（用于保持用户选择）
let currentSelectedDate = new Date();

// 日历数字区域展开状态（默认展开）
let calendarExpanded = true;

// 配置管理
let config = {
    backupPath: '',
    backupDays: 5
};

// 任务分类管理
let categories = [
    { name: 'shooting', color: '#0078D7' },  // 拍摄录像
    { name: 'material', color: '#28A745' },   // 素材管理
    { name: 'culture', color: '#FFC107' },    // 企业文化
    { name: '+', color: '#6C757D' }
];

// 当前选中的任务ID（用于分类抽屉）
let currentTaskId = null;
// 当前任务信息（用于分类抽屉）
let currentTaskInfo = null;

// 任务数据结构：匹配规格说明书
let tasksData = [];

async function loadTasks() {
    // 调用 preload.js 暴露的 API，请求主进程读取文件
    tasksData = await window.electronAPI.loadTasks();
    // 确保日历能够初始化
    if (tasksData.length === 0) {
        // 如果文件是空的，填充一些示例数据，方便用户开始
        tasksData = [
            { name: '欢迎使用！请点击我完成状态切换', category: '企业文化', targetDate: formatDateKey(getToday()), status: 0 },
        ];
    }
    return tasksData;
}

async function saveTasks(data) {
    // 数据完整性检查和清理
    let cleanedData = [...data];
    
    // 1. 删除空任务条（名称为空或未定义的任务）
    cleanedData = cleanedData.filter(task => task.name && task.name.trim() !== '');
    
    // 2. 确保所有任务都有完整的 targetDate 字段
    cleanedData = cleanedData.map(task => {
        if (!task.targetDate || task.targetDate.trim() === '') {
            console.warn(`Task "${task.name}" missing targetDate, setting to today`);
            return {
                ...task,
                targetDate: formatDateKey(new Date())
            };
        }
        return task;
    });
    
    // 3. 确保所有任务都有完整的 status 字段
    cleanedData = cleanedData.map(task => {
        if (task.status === undefined || task.status === null) {
            console.warn(`Task "${task.name}" missing status, setting to 0 (待办)`);
            return {
                ...task,
                status: 0
            };
        }
        return task;
    });
    
    // 4. 确保所有任务都有完整的 category 字段
    cleanedData = cleanedData.map(task => {
        if (!task.category || task.category.trim() === '') {
            console.warn(`Task "${task.name}" missing category, setting to default`);
            const firstCategory = categories.find(c => c.name !== '+');
            return {
                ...task,
                category: firstCategory ? firstCategory.name : '未分类'
            };
        }
        return task;
    });
    
    // 5. 只保留必要的字段
    cleanedData = cleanedData.map(task => ({
        name: task.name,
        category: task.category,
        targetDate: task.targetDate,
        status: task.status
    }));
    
    // 调用 preload.js 暴露的 API，请求主进程写入文件
    window.electronAPI.saveTasks(cleanedData);
    tasksData = cleanedData;
    // 注意：这里重新渲染日历，但不会触发保存
    await renderCalendar(); // 数据变化后，重新渲染日历和任务列表
}

// 保存分类数据
async function saveCategories() {
    // 过滤掉添加按钮分类
    const categoriesToSave = categories.filter(c => c.name !== '+');
    // 调用 preload.js 暴露的 API，请求主进程写入分类文件
    window.electronAPI.saveCategories(categoriesToSave);
}

// 加载分类数据
async function loadCategories() {
    // 调用 preload.js 暴露的 API，请求主进程读取分类文件
    const loadedCategories = await window.electronAPI.loadCategories();
    if (loadedCategories && loadedCategories.length > 0) {
        // 直接使用加载的分类，确保第一个分类是默认分类
        categories = [...loadedCategories, { name: '+', color: '#6C757D' }];
    }
    return categories;
}

// 2. 任务创建函数（智能版本）
async function addTask(name) {
    if (!name.trim()) return;

    // 随机生成ID
    const newId = `T${Date.now()}`;

    // 获取当前选中的日期
    const selectedDayElement = document.querySelector('.day-cell.selected-day');
    let targetDate = formatDateKey(getToday()); // 默认为今天
    let taskStatus = 0; // 默认为待办

    if (selectedDayElement) {
        // 从选中的日期元素获取日期信息
        const dayNumber = parseInt(selectedDayElement.querySelector('span').innerText);
        const selectedDate = new Date(currentDisplayMonth.getFullYear(), currentDisplayMonth.getMonth(), dayNumber);
        targetDate = formatDateKey(selectedDate);

        // 智能设置任务状态
        const todayDate = new Date();
        todayDate.setHours(0, 0, 0, 0);
        const selectedDateOnly = new Date(selectedDate);
        selectedDateOnly.setHours(0, 0, 0, 0);

        if (selectedDateOnly < todayDate) {
            // 过去日期，默认为已完成
            taskStatus = 1;
        } else if (selectedDateOnly > todayDate) {
            // 未来日期，默认为待办（目标状态）
            taskStatus = 0;
        } else {
            // 今天，保持默认待办状态
            taskStatus = 0;
        }
    }

    // 默认为设置中第一个非添加按钮的分类
    const firstCategory = categories.find(c => c.name !== '+');
    const defaultCategoryName = firstCategory ? firstCategory.name : null; // 如果没有分类，则不设置分类

    const newTask = {
        name: name.trim(),
        category: defaultCategoryName,
        targetDate: targetDate,
        status: taskStatus, // 智能状态
    };

    const currentTasks = await loadTasks();
    currentTasks.push(newTask);
    await saveTasks(currentTasks);

    // 清空输入框
    document.getElementById('task-input').value = '';

    // 重新渲染选中日期任务列表
    if (selectedDayElement) {
        const dayNumber = parseInt(selectedDayElement.querySelector('span').innerText);
        const selectedDate = new Date(currentDisplayMonth.getFullYear(), currentDisplayMonth.getMonth(), dayNumber);
        renderDailyTasks(selectedDate);
    }
    
    // 刷新看板数据
    renderDashboardData();
}

// 3. 任务状态切换函数 (点击状态点时触发)
async function toggleTaskStatus(taskName, category, targetDate) {
    const currentTasks = await loadTasks();
    const taskIndex = currentTasks.findIndex(t => 
        t.name === taskName && 
        t.category === category && 
        t.targetDate === targetDate
    );

    if (taskIndex !== -1) {
        // 切换状态: 0 (待办) -> 1 (完成), 1 (完成) -> 0 (待办)
        currentTasks[taskIndex].status = 1 - currentTasks[taskIndex].status;
        await saveTasks(currentTasks);
        
        // 重新渲染当前选中日期的任务列表
        const selectedDayElement = document.querySelector('.day-cell.selected-day');
        if (selectedDayElement) {
            const dayNumber = parseInt(selectedDayElement.querySelector('span').innerText);
            const selectedDate = new Date(currentDisplayMonth.getFullYear(), currentDisplayMonth.getMonth(), dayNumber);
            renderDailyTasks(selectedDate);
        }
        
        // 实时更新数据看板
        renderDashboardData();
    }
}

// 3.1 任务名称二次编辑函数 (点击任务名称时触发)
async function editTaskName(taskName, category, targetDate, taskNameElement) {
    const currentTasks = await loadTasks();
    const taskIndex = currentTasks.findIndex(t => 
        t.name === taskName && 
        t.category === category && 
        t.targetDate === targetDate
    );

    if (taskIndex !== -1) {
        const originalText = taskNameElement.innerText;
        
        // 创建输入框
        const input = document.createElement('input');
        input.type = 'text';
        input.value = originalText;
        input.className = 'task-edit-input';
        
        // 替换任务名称元素
        taskNameElement.parentNode.replaceChild(input, taskNameElement);
        input.focus();
        input.select();
        
        // 失焦时保存
        input.addEventListener('blur', async () => {
            const newText = input.value.trim();
            if (newText && newText !== originalText) {
                currentTasks[taskIndex].name = newText;
                await saveTasks(currentTasks);
            }
            
            // 重新渲染当前选中日期的任务列表
            const selectedDayElement = document.querySelector('.day-cell.selected-day');
            if (selectedDayElement) {
                const dayNumber = parseInt(selectedDayElement.querySelector('span').innerText);
                const selectedDate = new Date(currentDisplayMonth.getFullYear(), currentDisplayMonth.getMonth(), dayNumber);
                renderDailyTasks(selectedDate);
            }
        });
        
        // 回车键保存
        input.addEventListener('keydown', async (e) => {
            if (e.key === 'Enter') {
                input.blur();
            }
        });
    }
}


// 4. 渲染任务列表 (右下角今日/选中日期的任务)
function renderDailyTasks(date = getToday()) {
    const dateKeyToFilter = formatDateKey(date);
    const tasksForSelectedDay = tasksData.filter(task =>
        task.targetDate === dateKeyToFilter
    );
    const container = document.getElementById('daily-task-list');

    container.innerHTML = '';

    if (tasksForSelectedDay.length === 0) {
        container.innerHTML = `<div style="font-size: 13px; color: #999; text-align: center; padding-top: 20px;">
            此日期无任务记录
        </div>`;
        return;
    }

    // 渲染任务列表
    tasksForSelectedDay.forEach(task => {
        const item = document.createElement('div');
        item.className = 'task-item';

        // 设置任务分类颜色边框和背景，没有分类的任务使用第一个分类的颜色
        const firstCategory = categories.find(c => c.name !== '+');
        const effectiveCategory = categories.find(c => c.name === (task.category || (firstCategory ? firstCategory.name : null)));
        if (effectiveCategory) {
            item.style.borderLeft = `4px solid ${effectiveCategory.color}`;
            item.style.backgroundColor = `${effectiveCategory.color}15`; // 添加轻微背景色
        }

        const statusDot = document.createElement('span');
        // 根据状态设置样式
        statusDot.className = `status-dot ${task.status === 1 ? 'status-green' : 'status-orange'}`;
        // 状态点绑定点击事件，用于切换状态
        statusDot.onclick = () => { toggleTaskStatus(task.name, task.category, task.targetDate); };

        const taskName = document.createElement('span');
        taskName.innerText = task.name;
        taskName.className = 'task-name';
        // 任务名称绑定点击事件，用于二次编辑
        taskName.onclick = () => { editTaskName(task.name, task.category, task.targetDate, taskName); };

        // 添加删除图标
        const deleteDot = document.createElement('span');
        deleteDot.className = 'delete-dot';
        // 删除图标绑定点击事件，用于删除任务
        deleteDot.onclick = (e) => {
            e.stopPropagation(); // 阻止事件冒泡
            deleteTask(task.name, task.category, task.targetDate);
        };

        // 添加右键事件监听，显示分类抽屉
        item.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            showCategoryDrawer(task.name, task.category, task.targetDate, e);
        });

        item.appendChild(statusDot);
        item.appendChild(taskName);
        item.appendChild(deleteDot);
        container.appendChild(item);
    });
}


// 5. 渲染日历的核心函数（支持月份切换）
async function renderCalendar() {
    try {
        const grid = document.getElementById('calendar-grid');
        const monthLabel = document.getElementById('current-month');

        // 安全检查：确保 DOM 元素存在
        if (!grid || !monthLabel) {
            console.error('Calendar DOM elements not found!', { grid, monthLabel });
            return;
        }

        // 1. 整理数据: 按日期聚合任务状态
        let tasks = await loadTasks();
        if (!tasks || !Array.isArray(tasks)) {
            console.error('Failed to load tasks or tasks is not an array');
            tasks = [];
        }

        const tasksByDate = tasks.reduce((acc, task) => {
            const dateKey = task.targetDate;
            if (!acc[dateKey]) {
                acc[dateKey] = { done: 0, todo: 0 };
            }
            if (task.status === 1) {
                acc[dateKey].done += 1;
            } else {
                acc[dateKey].todo += 1;
            }
            return acc;
        }, {});

        // 设置当前显示的月份标题（显示到具体日期）
        monthLabel.innerText = `${currentDisplayMonth.getFullYear()}年 ${currentDisplayMonth.getMonth() + 1}月 ${currentDisplayMonth.getDate()}日`;
        // 添加点击事件切换日历展开状态
        monthLabel.style.cursor = 'pointer';
        monthLabel.onclick = (e) => {
            // 阻止事件冒泡，避免其他点击事件干扰
            e.stopPropagation();
            toggleCalendarExpansion();
        };
        grid.innerHTML = '';

        // 添加星期头
        const weekDays = ['一', '二', '三', '四', '五', '六', '日'];
        weekDays.forEach(day => {
            const div = document.createElement('div');
            div.className = 'weekday-header';
            div.innerText = day;
            grid.appendChild(div);
        });

        // 计算日历偏移（使用currentDisplayMonth）
        const year = currentDisplayMonth.getFullYear();
        const month = currentDisplayMonth.getMonth();
        const firstDayOfMonth = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        let startOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

        // 填充空白格子
        for (let i = 0; i < startOffset; i++) {
            grid.appendChild(document.createElement('div'));
        }

        // 填充每一天
        for (let d = 1; d <= daysInMonth; d++) {
            const cell = document.createElement('div');
            cell.className = 'day-cell';

            const currentDayDate = new Date(year, month, d);
            const dateKey = formatDateKey(currentDayDate);

            // Today class（只在当前月份显示今天高亮）
            const todayDateOnly = new Date(getToday());
            todayDateOnly.setHours(0, 0, 0, 0);
            const currentDayDateOnly = new Date(currentDayDate);
            currentDayDateOnly.setHours(0, 0, 0, 0);

            if (dateKey === formatDateKey(getToday()) &&
                currentDisplayMonth.getMonth() === getToday().getMonth() &&
                currentDisplayMonth.getFullYear() === getToday().getFullYear()) {
                cell.classList.add('today');
            }

            // 绑定点击事件：选中日期并渲染任务列表
            cell.onclick = () => {
                // 移除所有选中状态
                document.querySelectorAll('.day-cell').forEach(c => c.classList.remove('selected-day'));
                // 添加当前选中状态
                cell.classList.add('selected-day');
                // 更新当前选中日期
                currentSelectedDate = currentDayDate;
                // 渲染选中日期的任务
                renderDailyTasks(currentDayDate);
            };

            // 显示数字
            const dayNumber = document.createElement('span');
            dayNumber.innerText = d;
            cell.appendChild(dayNumber);

            // 渲染圆点
            if (tasksByDate[dateKey]) {
                const dotsContainer = document.createElement('div');
                dotsContainer.className = 'dots-container';

                const data = tasksByDate[dateKey];
                const displayLimit = 5;
                const totalDots = Math.min(data.done + data.todo, displayLimit);

                for (let i = 0; i < totalDots; i++) {
                    const dot = document.createElement('div');
                    dot.className = 'task-dot';
                    if (i < data.done) {
                        dot.classList.add('done');
                    } else {
                        dot.classList.add('todo');
                    }
                    dotsContainer.appendChild(dot);
                }

                cell.appendChild(dotsContainer);
            }

            grid.appendChild(cell);
        }

        // 默认选中逻辑：根据当前选中日期进行选中
        if (currentDisplayMonth.getMonth() === currentSelectedDate.getMonth() &&
            currentDisplayMonth.getFullYear() === currentSelectedDate.getFullYear()) {
            const selectedDateKey = formatDateKey(currentSelectedDate);
            const selectedCell = Array.from(document.querySelectorAll('.day-cell')).find(cell => {
                const cellDate = new Date(year, month, parseInt(cell.querySelector('span').innerText));
                return formatDateKey(cellDate) === selectedDateKey;
            });
            
            if (selectedCell) {
                selectedCell.classList.add('selected-day');
                renderDailyTasks(currentSelectedDate);
            } else if (currentDisplayMonth.getMonth() === getToday().getMonth() &&
                       currentDisplayMonth.getFullYear() === getToday().getFullYear()) {
                // 如果选中日期不在当前月份，但当前月份是今天所在月份，则选中今天
                const todayCell = document.querySelector('.day-cell.today');
                if (todayCell) {
                    todayCell.classList.add('selected-day');
                    currentSelectedDate = getToday();
                    renderDailyTasks(getToday());
                }
            }
        } else {
            // 非当前月份，清空选中状态
            document.querySelectorAll('.day-cell').forEach(c => c.classList.remove('selected-day'));
            document.getElementById('daily-task-list').innerHTML = '<div style="font-size: 13px; color: #999; text-align: center; padding-top: 20px;">请选择日期查看任务</div>';
        }
    } catch (error) {
        console.error('Error rendering calendar:', error);
    }
}


// 切换日历数字区域展开状态
function toggleCalendarExpansion() {
    calendarExpanded = !calendarExpanded;
    const calendarGrid = document.getElementById('calendar-grid');
    
    if (calendarExpanded) {
        // 展开：显示日历网格
        calendarGrid.style.maxHeight = '400px';
        calendarGrid.style.opacity = '1';
    } else {
        // 折叠：隐藏日历网格
        calendarGrid.style.maxHeight = '0';
        calendarGrid.style.opacity = '0';
    }
}

// 月份切换函数
function navigateMonth(direction) {
    if (direction === 'prev') {
        currentDisplayMonth.setMonth(currentDisplayMonth.getMonth() - 1);
    } else if (direction === 'next') {
        currentDisplayMonth.setMonth(currentDisplayMonth.getMonth() + 1);
    }
    renderCalendar();
}

// 6. 初始化事件监听器
function initializeListeners() {
    // 绑定月份导航按钮
    document.getElementById('prev-month-btn').addEventListener('click', () => navigateMonth('prev'));
    document.getElementById('next-month-btn').addEventListener('click', () => navigateMonth('next'));

    // 绑定任务输入框的 Enter 键 (提交任务)
    const taskInput = document.getElementById('task-input');
    taskInput.addEventListener('keypress', async (e) => {
        if (e.key === 'Enter') {
            e.preventDefault(); // 阻止回车默认行为，防止奇怪的换行
            await addTask(taskInput.value);
            renderSuggestionBubble([]); // 提交后隐藏气泡
        }
    });

    // 绑定实时输入事件 (智能检测)
    taskInput.addEventListener('input', async (e) => {
        await checkSmartDetection(e.target.value);
    });
    
    // 移除自动添加任务的失去焦点事件，避免与建议功能冲突
    // 任务只能通过回车键手动添加
    
    // 绑定"选中日期任务"标题点击事件 (复制当日任务到剪贴板)
    const dailyTaskTitle = document.getElementById('daily-task-title');
    if (dailyTaskTitle) {
        dailyTaskTitle.addEventListener('click', async () => {
            await copyDailyTasksToClipboard();
        });
    }
}

// 主题管理功能
let currentTheme = 'light'; // 默认浅色主题

// 初始化主题
function initializeTheme() {
    // 从本地存储获取主题偏好
    const savedTheme = localStorage.getItem('appTheme');
    
    // 检测系统主题
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    // 确定最终主题：本地存储 > 系统主题 > 默认浅色
    currentTheme = savedTheme || (systemPrefersDark ? 'dark' : 'light');
    
    // 应用主题
    applyTheme(currentTheme);
    
    // 监听系统主题变化
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (!localStorage.getItem('appTheme')) {
            // 只有在没有本地存储偏好时，才跟随系统主题变化
            currentTheme = e.matches ? 'dark' : 'light';
            applyTheme(currentTheme);
        }
    });
}

// 应用主题
function applyTheme(theme) {
    const root = document.documentElement;
    
    if (theme === 'dark') {
        root.classList.add('dark-mode');
    } else {
        root.classList.remove('dark-mode');
    }
    
    // 保存主题到本地存储
    localStorage.setItem('appTheme', theme);
    currentTheme = theme;
}

// 切换主题
function toggleTheme() {
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme(newTheme);
}

// 7. 启动应用
async function initializeApp() {
    // 启动时，先从文件加载数据
    await loadTasks();
    await loadCategories();

    renderCalendar();
    
    // 确保日历默认展开
    if (!calendarExpanded) {
        toggleCalendarExpansion();
    }
    
    initializeListeners();
    bindDashboardListeners();
    renderDashboardData();
    
    // 初始化主题
    initializeTheme();

    // 启动自动备份监听
    setupAppClosingListener();

    // 初始化设置界面
    await initializeSettings();

    // 启动日历自动刷新机制
    setupCalendarAutoRefresh();
    
    // 启动下班倒计时
    startCountdown();
}

initializeApp();

// 监听主进程发来的关闭通知，执行最终保存和退出
function setupAppClosingListener() {
    // 先移除之前的监听器（如果存在）
    window.electronAPI.removeAppClosingListener?.();

    // 注册新的监听器
    window.electronAPI.onAppClosing(() => {
        console.log('App closing detected. Performing final save and backup...');
        // 调用新的 API，将任务数据传给主进程进行保存、备份和退出
        window.electronAPI.finalSaveAndQuit(tasksData);
    });
}

// 日历自动刷新机制 - 优化版
function setupCalendarAutoRefresh() {
    let lastDate = getToday().toDateString();
    let nextDayTimer = null;
    
    // 计算距离第二天零点的时间差
    function getTimeUntilNextDay() {
        const now = new Date();
        const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        return nextDay.getTime() - now.getTime();
    }
    
    // 检查日期变化并更新日历
    function checkDateChange() {
        const currentDate = getToday().toDateString();
        const currentDateKey = formatDateKey(getToday());
        
        // 如果日期变化了，重新渲染日历
        if (currentDate !== lastDate) {
            console.log('Date changed, refreshing calendar...');
            
            // 获取昨天的日期
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayDateKey = formatDateKey(yesterday);
            
            // 自动将昨天未完成的任务流到今天
            const tasksToMove = tasksData.filter(task => task.targetDate === yesterdayDateKey && task.status === 0);
            if (tasksToMove.length > 0) {
                console.log(`Moving ${tasksToMove.length} unfinished tasks to today...`);
                tasksToMove.forEach(task => {
                    task.targetDate = currentDateKey;
                });
                // 保存更新后的任务数据
                saveTasks(tasksData);
            }
            
            lastDate = currentDate;
            
            // 更新当前显示月份和选中日期
            currentDisplayMonth = new Date();
            currentDisplayMonth.setDate(1);
            currentSelectedDate = getToday();
            
            // 重新渲染日历和任务列表
            renderCalendar();
        }
        
        // 设置下一次检查的定时器
        scheduleNextCheck();
    }
    
    // 安排下一次检查
    function scheduleNextCheck() {
        // 清除之前的定时器
        if (nextDayTimer) {
            clearTimeout(nextDayTimer);
        }
        
        // 计算距离第二天零点的时间差
        const timeUntilNextDay = getTimeUntilNextDay();
        
        // 设置定时器，在第二天零点检查日期变化
        nextDayTimer = setTimeout(() => {
            checkDateChange();
        }, timeUntilNextDay + 1000); // 加1秒确保已经到了第二天
        
        // 保存定时器ID，以便在需要时清除
        window.calendarRefreshInterval = nextDayTimer;
    }
    
    // 页面可见性变化时检查日期
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            // 页面变为可见时检查日期变化
            checkDateChange();
        }
    });
    
    // 窗口恢复显示时检查日期
    window.addEventListener('focus', () => {
        checkDateChange();
    });
    
    // 初始安排检查
    scheduleNextCheck();
}

// 下班倒计时功能
function startCountdown() {
    const countdownDisplay = document.getElementById('countdown-display');
    if (!countdownDisplay) return;
    
    // 每秒更新一次倒计时
    function updateCountdown() {
        const now = new Date();
        const hours = now.getHours();
        const minutes = now.getMinutes();
        const seconds = now.getSeconds();
        const totalMinutes = hours * 60 + minutes;
        
        let targetTime, message, color;
        let isCountUp = false; // 是否为正计时
        
        // 根据时间段设置不同的目标时间、消息和颜色
        if (totalMinutes < 8 * 60) {
            // 早上：显示开工倒计时
            targetTime = new Date(now);
            targetTime.setHours(8, 0, 0, 0);
            message = '牛马开工还有：';
            color = '#FFA500'; // 橙色
        } else if (totalMinutes < 12 * 60) {
            // 上午：显示午饭倒计时
            targetTime = new Date(now);
            targetTime.setHours(12, 0, 0, 0);
            message = '午饭开吃还有：';
            color = '#FFA500'; // 橙色
        } else if (totalMinutes < 13 * 60 + 30) {
            // 12点到1点半：显示干饭时间
            targetTime = new Date(now);
            targetTime.setHours(13, 30, 0, 0);
            message = '干饭睡觉时间：';
            color = '#00FF00'; // 绿色
        } else if (totalMinutes < 17 * 60 + 30) {
            // 1点半到5点半：显示下班倒计时
            targetTime = new Date(now);
            targetTime.setHours(17, 30, 0, 0);
            message = '距离关机还有：';
            color = '#FFA500'; // 橙色
        } else if (totalMinutes < 17 * 60 + 30 + 8 * 60) {
            // 5点半到1点半：显示无偿加班时间
            targetTime = new Date(now);
            targetTime.setHours(17, 30, 0, 0);
            message = '已经无偿加班：';
            isCountUp = true;
            color = '#FF0000'; // 红色
        } else {
            // 超过8小时加班：隐藏倒计时
            countdownDisplay.textContent = '';
            return;
        }
        
        // 计算时间差
        let timeDiff;
        if (isCountUp) {
            // 正计时：当前时间减去目标时间
            timeDiff = now.getTime() - targetTime.getTime();
        } else {
            // 倒计时：目标时间减去当前时间
            timeDiff = targetTime.getTime() - now.getTime();
        }
        
        // 计算小时、分钟、秒
        const diffHours = Math.floor(timeDiff / (1000 * 60 * 60));
        const diffMinutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
        const diffSeconds = Math.floor((timeDiff % (1000 * 60)) / 1000);
        
        // 格式化倒计时
        const formattedTime = `${diffHours.toString().padStart(2, '0')}:${diffMinutes.toString().padStart(2, '0')}:${diffSeconds.toString().padStart(2, '0')}`;
        
        // 更新显示
        countdownDisplay.textContent = `${message}${formattedTime}`;
        countdownDisplay.style.color = color;
    }
    
    // 初始更新
    updateCountdown();
    
    // 每秒更新一次
    const countdownInterval = setInterval(updateCountdown, 1000);
    
    // 保存定时器ID，以便在需要时清除
    window.countdownInterval = countdownInterval;
}

// --- 看板切换逻辑 ---
let isTargetView = true;

function toggleView() {
    const targetPanel = document.getElementById('TargetPanel');
    const achievementPanel = document.getElementById('AchievementPanel');
    const viewName = document.getElementById('current-view-name');

    if (isTargetView) {
        // 从目标切换到成就
        targetPanel.classList.remove('active');
        achievementPanel.classList.add('active');
        viewName.innerText = '成就总结';
        // 渲染图表 (下一轮会实现)
        renderCharts();
    } else {
        // 从成就切换回目标
        achievementPanel.classList.remove('active');
        targetPanel.classList.add('active');
        viewName.innerText = '目标概览';
    }

    isTargetView = !isTargetView;
}

// --- 看板数据统计与渲染 ---

// 辅助函数：获取本周的开始和结束日期 (周一到周日)
function getWeekRange() {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0 = Sunday, 1 = Monday
    const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1); // 调整为周一为一周开始

    const startOfWeek = new Date(today.setDate(diff));
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    return { start: startOfWeek, end: endOfWeek };
}

// 当前筛选的分类（用于待办任务列表）
let currentFilterCategory = null; // null 表示显示所有分类

async function renderDashboardData() {
    const allTasks = await loadTasks();
    const currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    let todoListHTML = '';
    const categoryCounts = {}; // 按分类统计待办任务数量

    allTasks.forEach(task => {
        const taskDate = new Date(task.targetDate);
        taskDate.setHours(0, 0, 0, 0);

        // 显示所有未完成的任务（包括今天和未来）
        if (task.status === 0 && taskDate >= currentDate) {
            // 获取第一个非添加按钮的分类
        const firstCategory = categories.find(c => c.name !== '+');
        
        // 统计分类数量，没有分类的任务自动分配给第一个分类
        const categoryName = task.category || (firstCategory ? firstCategory.name : '未分类');
        if (!categoryCounts[categoryName]) {
            categoryCounts[categoryName] = 0;
        }
        // 使用parseTaskCount函数解析任务数量
        categoryCounts[categoryName] += parseTaskCount(task.name);

        // 如果有筛选条件，只显示对应分类的任务
        const effectiveCategoryName = task.category || (firstCategory ? firstCategory.name : '未分类');
        if (currentFilterCategory === null || effectiveCategoryName === currentFilterCategory) {
            // 计算倒计时天数
            const daysLeft = Math.ceil((taskDate - currentDate) / (1000 * 60 * 60 * 24));
            const countdownText = daysLeft === 0 ? '今日到期' : `${daysLeft}天`;
            
            // 获取分类信息，没有分类的任务使用第一个分类的颜色
            const firstCategory = categories.find(c => c.name !== '+');
            const effectiveCategory = categories.find(c => c.name === (task.category || (firstCategory ? firstCategory.name : null)));
            const categoryColor = effectiveCategory ? effectiveCategory.color : '#999999';
            
            // 构建待办列表 HTML
            todoListHTML += `
                <div class="task-item" style="border-left: 4px solid ${categoryColor}; background-color: ${categoryColor}15;">
                    <span class="status-dot status-orange" onclick="selectTaskDate('${task.targetDate}')"></span>
                    <span style="flex: 1;" onclick="selectTaskDate('${task.targetDate}')">${task.name}</span>
                    <span class="task-countdown">${countdownText}</span>
                </div>
            `;
        }
        }
    });

    // 渲染分类统计标签
    const categoryBadgesHTML = renderCategoryBadges(categoryCounts);
    
    // 更新标题
    const titleElement = document.querySelector('#TargetPanel .detail-section h3');
    if (titleElement) {
        titleElement.innerHTML = `待办任务 ${categoryBadgesHTML}`;
    }

    // 更新待办列表
    const todoListContainer = document.getElementById('weekly-todo-list');
    
    if (todoListHTML) {
        todoListContainer.innerHTML = todoListHTML;
    } else {
        const filterText = currentFilterCategory ? '此分类暂无' : '暂无';
        todoListContainer.innerHTML = `<p style="color: #999; text-align: center; padding-top: 20px;">${filterText}待办任务</p>`;
    }
}

// 渲染分类统计徽章
function renderCategoryBadges(categoryCounts) {
    let badgesHTML = '';
    
    // 始终显示"全部"按钮
    badgesHTML = `<span class="category-badge category-badge-all ${currentFilterCategory === null ? 'active' : ''}" 
                        onclick="toggleCategoryFilter(null)"
                        title="显示全部">
                    全部
                  </span>`;
    
    // 遍历所有分类，按顺序显示徽章
    categories.forEach(category => {
        if (category.name !== '+') {
            const count = categoryCounts[category.name] || 0;
            if (count > 0) {
                badgesHTML += `
                    <span class="category-badge ${currentFilterCategory === category.name ? 'active' : ''}" 
                          style="background-color: ${category.color};"
                          onclick="toggleCategoryFilter('${category.name}')"
                          title="${category.name}: ${count}个任务">
                        ${count}
                    </span>
                `;
            }
        }
    });
    
    return badgesHTML;
}

// 切换分类筛选
function toggleCategoryFilter(categoryName) {
    currentFilterCategory = categoryName;
    renderDashboardData();
}

// 选择任务日期并切换到对应日历日期
function selectTaskDate(dateString) {
    const taskDate = new Date(dateString);
    
    // 更新当前显示月份
    currentDisplayMonth = new Date(taskDate.getFullYear(), taskDate.getMonth(), 1);
    
    // 更新当前选中日期
    currentSelectedDate = taskDate;
    
    // 重新渲染日历
    renderCalendar();
    
    // 确保日历展开
    if (!calendarExpanded) {
        toggleCalendarExpansion();
    }
}

// --- 智能输入提示逻辑 ---

async function checkSmartDetection(inputText) {
    const minScore = 6; // 最低相似度得分 (对应3个字符包含关系)
    const currentTasks = await loadTasks();
    const suggestions = [];

    if (!inputText || inputText.length < 3) {
        renderSuggestionBubble([]); // 输入太短，隐藏气泡
        return;
    }

    const uniqueSuggestions = {}; // 用于去重 (如果任务名相同，只显示一个)

    currentTasks.forEach(task => {
        const score = getSimilarityScore(inputText, task.name);

        if (score >= minScore && !uniqueSuggestions[task.name]) {
            uniqueSuggestions[task.name] = {
                name: task.name,
                category: task.category,
                score: score
            };
        }
    });

    suggestions.push(...Object.values(uniqueSuggestions));

    // 按得分降序排列
    suggestions.sort((a, b) => b.score - a.score);

    renderSuggestionBubble(suggestions.slice(0, 5)); // 最多显示5条
}


// 点击提示项，应用建议
function applySuggestion(name, category) {
    const taskInput = document.getElementById('task-input');
    taskInput.value = name; // 自动填充任务名称

    // 隐藏气泡
    renderSuggestionBubble([]);

    // 可以在这里弹出窗口让用户编辑分类，但当前为了简化流程，直接填充。
    taskInput.focus();
}


// 渲染提示气泡 UI
function renderSuggestionBubble(suggestions) {
    const bubble = document.getElementById('suggestion-bubble');
    const taskInput = document.getElementById('task-input');

    if (suggestions.length === 0) {
        bubble.style.display = 'none';
        return;
    }

    bubble.innerHTML = '';

    suggestions.forEach(s => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.onclick = () => applySuggestion(s.name, s.category);

        const nameSpan = document.createElement('span');
        nameSpan.innerText = s.name;

        const categorySpan = document.createElement('span');
        categorySpan.className = 'suggestion-category';
        categorySpan.innerText = s.category;

        item.appendChild(nameSpan);
        item.appendChild(categorySpan);
        bubble.appendChild(item);
    });

    // 计算气泡位置：在输入框正上方居中
    const inputRect = taskInput.getBoundingClientRect();
    const bubbleWidth = 360; // 气泡固定宽度，与输入框一致
    const leftPosition = inputRect.left + (inputRect.width - bubbleWidth) / 2;
    
    bubble.style.display = 'block';
    bubble.style.position = 'fixed';
    bubble.style.left = leftPosition + 'px';
    bubble.style.bottom = (window.innerHeight - inputRect.top + 10) + 'px';
    bubble.style.width = bubbleWidth + 'px';
}



let categoryChartInstance = null; // 用于存储图表实例，防止重复创建
let currentChartType = 'pie'; // 当前图表类型：pie 或 bar
let currentChartRange = 'week'; // 当前统计范围：week, month, year, custom
let customStartDate = null; // 自定义开始日期
let customEndDate = null; // 自定义结束日期

// 获取指定范围的开始和结束日期
function getDateRange(range) {
    const today = new Date();
    let start, end;
    
    if (range === 'custom') {
        // 自定义时段
        if (customStartDate && customEndDate) {
            start = new Date(customStartDate);
            start.setHours(0, 0, 0, 0);
            end = new Date(customEndDate);
            end.setHours(23, 59, 59, 999);
        } else {
            // 如果没有设置，默认返回本周
            return getDateRange('week');
        }
    } else if (range === 'week') {
        const dayOfWeek = today.getDay();
        const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        start = new Date(today.getFullYear(), today.getMonth(), diff);
        start.setHours(0, 0, 0, 0);
        end = new Date(start);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);
    } else if (range === 'month') {
        start = new Date(today.getFullYear(), today.getMonth(), 1);
        start.setHours(0, 0, 0, 0);
        end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        end.setHours(23, 59, 59, 999);
    } else if (range === 'year') {
        start = new Date(today.getFullYear(), 0, 1);
        start.setHours(0, 0, 0, 0);
        end = new Date(today.getFullYear(), 11, 31);
        end.setHours(23, 59, 59, 999);
    }
    
    return { start, end };
}

// 获取特定类别的任务数据和统计信息
async function getCategoryTaskDetails(categoryName) {
    const { start, end } = getDateRange(currentChartRange);
    const allTasks = await loadTasks();
    
    // 筛选指定范围内和指定类别的已完成任务
    const categoryTasks = allTasks.filter(task => {
        const taskDate = new Date(task.targetDate);
        
        // 获取任务分类名称
        const firstCategory = categories.find(c => c.name !== '+');
        const effectiveCategoryName = task.category || (firstCategory ? firstCategory.name : '未分类');
        
        // 必须是范围内 AND 已完成 AND 指定分类
        return taskDate >= start && 
               taskDate <= end && 
               task.status === 1 && 
               effectiveCategoryName === categoryName;
    });
    
    // 生成统一的格式化内容
    const details = generateUnifiedCategoryDetails(categoryName, categoryTasks, currentChartRange, start, end);
    
    return {
        tasks: categoryTasks,
        summary: details
    };
}

// 生成统一的分类任务详情格式
function generateUnifiedCategoryDetails(categoryName, tasks, range, startDate, endDate) {
    // 生成时间范围描述
    let rangeText = '';
    if (range === 'custom' && customStartDate && customEndDate) {
        const startStr = new Date(customStartDate).toLocaleDateString('zh-CN');
        const endStr = new Date(customEndDate).toLocaleDateString('zh-CN');
        rangeText = `${startStr} 至 ${endStr}`;
    } else {
        rangeText = range === 'week' ? '本周' : 
                   range === 'month' ? '本月' : '本年';
    }
    
    // 统计相同任务名称的数量和总数量
    const taskCountMap = {};
    let totalTasks = 0;
    
    tasks.forEach(task => {
        const taskName = task.name;
        const taskCount = parseTaskCount(taskName);
        totalTasks += taskCount;
        
        if (taskCountMap[taskName]) {
            taskCountMap[taskName] += taskCount;
        } else {
            taskCountMap[taskName] = taskCount;
        }
    });
    
    // 生成统一的格式化输出
    let details = `${categoryName}x${totalTasks}：\n`;
    
    // 按任务名称输出，并显示数量
    Object.keys(taskCountMap).forEach(taskName => {
        const count = taskCountMap[taskName];
        // 检查任务名称是否已经包含数量后缀
        const hasCountSuffix = /(x\d+)$/.test(taskName);
        if (hasCountSuffix) {
            // 任务名称已经包含数量后缀，直接输出
            details += `${taskName}\n`;
        } else if (count > 1) {
            // 任务名称不包含数量后缀，但实际数量大于1，添加数量后缀
            details += `${taskName}x${count}\n`;
        } else {
            // 任务名称不包含数量后缀，实际数量为1，直接输出
            details += `${taskName}\n`;
        }
    });
    
    return details;
}

// 辅助函数：聚合指定范围已完成任务的分类数据
async function getTaskCategoryData(range) {
    const { start, end } = getDateRange(range);
    const allTasks = await loadTasks();
    const categoryCounts = {};

    // 1. 过滤并统计指定范围内已完成任务
    allTasks.forEach(task => {
        const taskDate = new Date(task.targetDate);
        // 必须是范围内 AND 已完成
        if (taskDate >= start && taskDate <= end && task.status === 1) {
            // 获取第一个非添加按钮的分类
            const firstCategory = categories.find(c => c.name !== '+');
            
            // 获取分类名称，没有分类的任务使用第一个分类
            const effectiveCategoryName = task.category || (firstCategory ? firstCategory.name : '未分类');
            const categoryObj = categories.find(c => c.name === effectiveCategoryName);
            const categoryColor = categoryObj ? categoryObj.color : '#999999';
            
            // 统计分类数量，使用parseTaskCount解析实际任务数量
            if (!categoryCounts[effectiveCategoryName]) {
                categoryCounts[effectiveCategoryName] = {
                    count: 0,
                    color: categoryColor
                };
            }
            categoryCounts[effectiveCategoryName].count += parseTaskCount(task.name);
        }
    });

    // 2. 转换为 Chart.js 要求的格式
    const labels = Object.keys(categoryCounts);
    const data = labels.map(label => categoryCounts[label].count);
    const colors = labels.map(label => categoryCounts[label].color);

    return { labels, data, colors };
}

// 渲染 Chart.js 图表
async function renderCharts() {
    const { labels, data, colors } = await getTaskCategoryData(currentChartRange);
    const ctx = document.getElementById('category-chart');
    
    if (!ctx) return;

    // 如果图表实例已存在，先销毁它，再重新创建
    if (categoryChartInstance) {
        categoryChartInstance.destroy();
    }

    // 如果没有数据，则显示提示
    if (labels.length === 0) {
        const container = ctx.parentNode;
        const rangeText = currentChartRange === 'week' ? '本周' : 
                         currentChartRange === 'month' ? '本月' : '本年';
        container.innerHTML = `<p style="color: #999; text-align: center; padding-top: 80px;">${rangeText}暂无已完成任务数据。</p>`;
        // 重新添加canvas
        const newCanvas = document.createElement('canvas');
        newCanvas.id = 'category-chart';
        container.innerHTML = '';
        container.appendChild(newCanvas);
        return;
    }

    // 更新标题
    const chartTitle = document.getElementById('chart-title');
    let rangeText = '';
    if (currentChartRange === 'custom' && customStartDate && customEndDate) {
        const startStr = new Date(customStartDate).toLocaleDateString('zh-CN', {month: 'numeric', day: 'numeric'});
        const endStr = new Date(customEndDate).toLocaleDateString('zh-CN', {month: 'numeric', day: 'numeric'});
        rangeText = `${startStr}-${endStr}`;
    } else {
        rangeText = currentChartRange === 'week' ? '本周' : 
                   currentChartRange === 'month' ? '本月' : '本年';
    }
    chartTitle.textContent = `${rangeText}成果统计`;
    
    // 确保标题具有可点击样式
    chartTitle.style.cursor = 'pointer';
    chartTitle.style.userSelect = 'none';
    chartTitle.style.transition = 'color 0.2s ease';
    chartTitle.style.color = '#333';
    
    // 添加悬停效果
    chartTitle.onmouseenter = () => {
        chartTitle.style.color = '#0078D7';
    };
    
    chartTitle.onmouseleave = () => {
        chartTitle.style.color = '#333';
    };

    // 根据图表类型创建配置
    const chartConfig = {
        type: currentChartType === 'pie' ? 'doughnut' : 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: '完成任务数',
                data: data,
                backgroundColor: colors,
                borderWidth: currentChartType === 'pie' ? 2 : 0,
                borderColor: currentChartType === 'pie' ? (document.documentElement.classList.contains('dark-mode') ? '#838383ff' : '#ffffff') : undefined,
                hoverOffset: currentChartType === 'pie' ? 10 : undefined
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: currentChartType === 'bar' ? 2 : 1.5,
            onClick: async (event, elements) => {
                if (elements.length > 0) {
                    const index = elements[0].index;
                    const categoryName = labels[index];
                    
                    // 获取该类别的任务详情
                    const categoryDetails = await getCategoryTaskDetails(categoryName);
                    
                    // 使用统一的复制规则复制到剪贴板
                    window.electronAPI.copyToClipboard(categoryDetails.summary);
                    
                    // 显示提示
                    showNotification(`才 ${categoryName} 个吗`);
                }
            },
            plugins: {
                legend: {
                    display: currentChartType === 'pie',
                    position: 'bottom',
                    labels: {
                        font: {
                            family: 'Segoe UI',
                            size: 11
                        },
                        padding: 10
                    }
                },
                title: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const label = context.label || '';
                            const value = context.raw || 0;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return `${label}: ${value}个 (${percentage}%)`;
                        }
                    }
                }
            },
            scales: currentChartType === 'bar' ? {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                },
                x: {
                    grid: {
                        display: false
                    }
                }
            } : undefined
        }
    };

    categoryChartInstance = new Chart(ctx, chartConfig);
}

// 4. 生成格式化周报内容
async function generateWeeklySummary() {
    const { start, end } = getWeekRange();
    const allTasks = await loadTasks();

    // 筛选本周任务
    const weeklyTasks = allTasks.filter(task => {
        const taskDate = new Date(task.targetDate);
        return taskDate >= start && taskDate <= end;
    });

    // 统计已完成和待办任务的实际数量
    let total = 0;
    let completedCount = 0;
    let todoCount = 0;
    
    weeklyTasks.forEach(task => {
        const taskCount = parseTaskCount(task.name);
        total += taskCount;
        
        if (task.status === 1) {
            completedCount += taskCount;
        } else {
            todoCount += taskCount;
        }
    });

    const completed = weeklyTasks.filter(t => t.status === 1);
    const todo = weeklyTasks.filter(t => t.status === 0);

    let summaryText = `【${start.toLocaleDateString()} - ${end.toLocaleDateString()} 周报总结】
    
项目总览：共完成 ${completedCount} 个任务。

=== ✅ 本周完成任务 (${completedCount}) ===
`;
    completed.forEach(t => {
        // 获取第一个非添加按钮的分类
        const firstCategory = categories.find(c => c.name !== '+');
        const effectiveCategoryName = t.category || (firstCategory ? firstCategory.name : '未分类');
        summaryText += `[${effectiveCategoryName}] ${t.name}
`;
    });

    return summaryText;
}

// 显示通知
function showNotification(message) {
    // 创建通知元素
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background-color: #163a1cff;
        color: white;
        padding: 15px 20px;
        border-radius: 4px;
        z-index: 1000;
        box-shadow: 0 2px 10px #0e0e0e33;
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        font-size: 14px;
        opacity: 0;
        transition: opacity 0.3s ease;
    `;
    
    // 添加到页面
    document.body.appendChild(notification);
    
    // 显示通知
    setTimeout(() => {
        notification.style.opacity = '1';
    }, 100);
    
    // 3秒后隐藏通知
    setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}

// 复制当日任务到剪贴板
async function copyDailyTasksToClipboard() {
    try {
        const selectedDate = formatDateKey(currentSelectedDate || new Date());
        // 只复制已完成的任务
        const tasks = tasksData.filter(task => task.targetDate === selectedDate && task.status === 1);
        
        if (tasks.length === 0) {
            showNotification('当日没有已完成的任务可复制');
            return;
        }
        
        // 格式化所有任务文本，每行一个任务，不包含状态信息
        const taskText = tasks.map(task => task.name).join('\n');
        
        // 使用Electron API复制到剪贴板
        await window.electronAPI.copyToClipboard(taskText);
        
        // 显示成功提示
        showNotification(`才 ${tasks.length} 个任务啊？还行吧~`);
    } catch (error) {
        console.error('没搞成:', error);
        showNotification('没搞成勒！');
    }
}

// 复制图表统计结果到剪贴板
async function copyChartSummaryToClipboard() {
    try {
        // 获取当前统计范围的分类数据
        const { labels, data } = await getTaskCategoryData(currentChartRange);
        
        // 计算总类别数量和总任务数量
        const totalCategories = labels.length;
        const totalTasks = data.reduce((sum, count) => sum + count, 0);
        
        // 生成分类统计字符串
        const categoryStats = labels.map((label, index) => {
            return `${label}x${data[index]}`;
        }).join('，');
        
        // 生成最终格式化字符串
        const summary = `总结完成：${totalCategories}项${totalTasks}份，${categoryStats}`;
        
        // 复制到剪贴板
        await window.electronAPI.copyToClipboard(summary);
        
        // 显示成功通知
        showNotification('也就那样~');
    } catch (error) {
        console.error('没搞成勒:', error);
        showNotification('没搞成勒！');
    }
}

// 绑定事件：确保在应用启动时绑定
function bindDashboardListeners() {
    document.getElementById('view-switcher').addEventListener('click', toggleView);
    
    // 添加看板标题点击事件
    const viewNameElement = document.getElementById('current-view-name');
    if (viewNameElement) {
        viewNameElement.addEventListener('click', toggleView);
    }
    
    // 绑定主题切换按钮
    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', toggleTheme);
    }
    
    // 绑定图表标题点击事件，用于复制统计结果
    const chartTitle = document.getElementById('chart-title');
    if (chartTitle) {
        chartTitle.addEventListener('click', copyChartSummaryToClipboard);
        // 添加可点击样式
        chartTitle.style.cursor = 'pointer';
        chartTitle.style.userSelect = 'none';
    }
    
    // 绑定图表类型切换
    document.querySelectorAll('.chart-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const type = e.target.dataset.type;
            if (type && type !== currentChartType) {
                currentChartType = type;
                // 更新按钮状态
                document.querySelectorAll('.chart-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                // 重新渲染图表
                renderCharts();
            }
        });
    });
    
    // 绑定统计范围切换
    document.querySelectorAll('.range-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const range = e.target.dataset.range;
            if (range === 'custom') {
                // 打开自定义时段选择器
                showCustomRangeModal();
            } else if (range && range !== currentChartRange) {
                currentChartRange = range;
                // 更新按钮状态
                document.querySelectorAll('.range-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                // 重新渲染图表
                renderCharts();
            }
        });
    });
    
    // 绑定自定义时段选择器
    bindCustomRangeListeners();
}

// --- 设置管理功能 ---

// 1. 加载设置UI数据
async function loadSettingsUI() {
    try {
        const config = await window.electronAPI.loadConfig();

        // 填充备份天数输入框（已隐藏，但保持数据加载）
        const backupDaysInput = document.getElementById('backup-days-input');
        if (backupDaysInput) {
            backupDaysInput.value = config.backupDays || 5;
        }
    } catch (error) {
        console.error('Failed to load settings UI:', error);
    }
}

// 2. 处理路径选择
async function handlePathSelection() {
    try {
        const config = await window.electronAPI.loadConfig();
        const selectedPath = await window.electronAPI.openDirectoryDialog(config.backupPath || '');
        if (selectedPath) {
            // 自动保存路径
            const newConfig = {
                ...config,
                backupPath: selectedPath
            };
            await window.electronAPI.saveConfig(newConfig);
            console.log('Path saved automatically:', selectedPath);
        }
    } catch (error) {
        console.error('Failed to select path:', error);
    }
}

// 3. 保存设置
async function saveSettings() {
    try {
        const backupDaysInput = document.getElementById('backup-days-input');

        if (!backupDaysInput) {
            console.error('Settings input elements not found');
            return;
        }

        // 加载当前配置，确保保留备份路径
        const currentConfig = await window.electronAPI.loadConfig();
        const config = {
            ...currentConfig, // 保留现有配置（包括backupPath）
            backupDays: parseInt(backupDaysInput.value) || 5
        };

        // 保存配置到主进程
        window.electronAPI.saveConfig(config);

        // 关闭模态框
        const modal = document.getElementById('settings-modal');
        if (modal) {
            modal.style.display = 'none';
        }

        console.log('Settings saved successfully');
    } catch (error) {
        console.error('Failed to save settings:', error);
    }
}

// 4. 设置事件绑定
async function initializeSettings() {
    await loadSettingsUI();

    const modal = document.getElementById('settings-modal');

    // 打开设置按钮 (注意：ID 匹配 index.html 中的 open-settings-btn)
    document.getElementById('open-settings-btn').addEventListener('click', () => {
        loadSettingsUI(); // 每次打开都重新加载最新数据
        renderCategoryGrid(); // 确保分类容器正常显示
        modal.style.display = 'flex';
    });

    // 关闭设置按钮
    document.getElementById('close-settings-btn').addEventListener('click', () => {
        modal.style.display = 'none';
    });

    // 路径选择按钮
    document.getElementById('select-path-btn').addEventListener('click', handlePathSelection);

    // 年数据导出按钮
    document.getElementById('export-year-data-btn').addEventListener('click', exportYearData);

    // 保存按钮
    document.getElementById('save-settings-btn').addEventListener('click', saveSettings);

    // 点击背景关闭
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

// 在 initializeApp 中调用初始化设置

// 渲染设置面板
function renderSettings() {
    document.getElementById('backup-days-input').value = config.backupDays || 5;
    renderCategoryGrid();
}

// 年数据导出功能
async function exportYearData() {
    try {
        const config = await window.electronAPI.loadConfig();
        await window.electronAPI.exportYearData(tasksData, config);
        showNotification('年数据导出成功！');
    } catch (error) {
        console.error('Failed to export year data:', error);
        showNotification('年数据导出失败！', 'error');
    }
}

// 渲染任务分类池
function renderCategoryGrid() {
    const categoryGrid = document.getElementById('category-grid');
    if (!categoryGrid) return;
    
    categoryGrid.innerHTML = '';
    
    // 先渲染普通分类
    categories.forEach(category => {
        if (category.name !== '+') {
            const categoryItem = document.createElement('div');
            categoryItem.className = 'category-item';
            categoryItem.style.backgroundColor = category.color;
            categoryItem.textContent = category.name;
            categoryItem.dataset.categoryName = category.name;
            
            // 点击编辑分类名称
            categoryItem.addEventListener('click', (e) => {
                // 防止在编辑模式下重复触发
                if (categoryItem.contentEditable !== 'true') {
                    editCategoryName(category.name);
                }
            });
            
            // 右键显示分类操作菜单
            categoryItem.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                showCategoryContextMenu(category.name, e.clientX, e.clientY);
            });
            
            categoryGrid.appendChild(categoryItem);
        }
    });
    
    // 最后添加添加分类按钮
    const addCategory = categories.find(c => c.name === '+');
    if (addCategory) {
        const addItem = document.createElement('div');
        addItem.className = 'category-item add-category-btn';
        addItem.style.backgroundColor = addCategory.color;
        addItem.textContent = addCategory.name;
        addItem.dataset.categoryName = addCategory.name;
        
        // 点击添加新分类
        addItem.addEventListener('click', (e) => {
            addNewCategory();
        });
        
        categoryGrid.appendChild(addItem);
    }
}

// 编辑分类名称
function editCategoryName(categoryName) {
    const category = categories.find(c => c.name === categoryName);
    if (!category) return;
    
    const categoryItem = document.querySelector(`[data-category-name="${categoryName}"]`);
    if (!categoryItem || categoryItem.contentEditable === 'true') return; // 防止重复编辑
    
    categoryItem.classList.add('editable');
    categoryItem.contentEditable = 'true';
    categoryItem.focus();
    
    // 选中所有文本以便编辑
    const range = document.createRange();
    range.selectNodeContents(categoryItem);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    
    // 保存编辑
    const saveEdit = () => {
        const newName = categoryItem.textContent.trim();
        if (newName) {
            category.name = newName;
        } else {
            // 如果为空，恢复原名称
            categoryItem.textContent = category.name;
        }
        categoryItem.classList.remove('editable');
        categoryItem.contentEditable = 'false';
        categoryItem.removeEventListener('blur', saveEdit);
        categoryItem.removeEventListener('keydown', handleKeydown);
        // 保存分类数据到持久化存储
        saveCategories();
    };
    
    // 处理键盘事件
    const handleKeydown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            saveEdit();
        } else if (e.key === 'Escape') {
            categoryItem.textContent = category.name;
            saveEdit();
        }
    };
    
    categoryItem.addEventListener('blur', saveEdit);
    categoryItem.addEventListener('keydown', handleKeydown);
}

// 添加新分类
function addNewCategory() {
    const newCategory = {
        name: '新分类',
        color: '#6C757D'
    };
    categories.push(newCategory);
    renderCategoryGrid();
    editCategoryName(newCategory.name);
    // 保存分类数据到持久化存储
    saveCategories();
}

// 显示分类右键菜单
function showCategoryContextMenu(categoryName, x, y) {
    // 移除已存在的右键菜单
    const existingMenu = document.getElementById('category-context-menu');
    if (existingMenu) {
        existingMenu.remove();
    }
    
    // 创建右键菜单
    const menu = document.createElement('div');
    menu.id = 'category-context-menu';
    menu.className = 'category-context-menu';
    menu.style.position = 'fixed';
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    menu.style.zIndex = '1000';
    
    // 添加菜单项
    const colorOption = document.createElement('div');
    colorOption.className = 'context-menu-item';
    colorOption.textContent = '自定义颜色';
    colorOption.onclick = () => {
        menu.remove();
        setTimeout(() => {
            customizeCategoryColor(categoryName);
        }, 10);
    };
    
    const deleteOption = document.createElement('div');
    deleteOption.className = 'context-menu-item delete';
    deleteOption.textContent = '删除分类';
    deleteOption.onclick = () => {
        menu.remove();
        setTimeout(() => {
            deleteCategory(categoryName);
        }, 10);
    };
    
    menu.appendChild(colorOption);
    menu.appendChild(deleteOption);
    document.body.appendChild(menu);
    
    // 点击其他地方关闭菜单
    const closeMenu = (e) => {
        if (!menu.contains(e.target)) {
            menu.remove();
            document.removeEventListener('click', closeMenu);
        }
    };
    setTimeout(() => {
        document.addEventListener('click', closeMenu);
    }, 100);
}

// 自定义分类颜色
function customizeCategoryColor(categoryName) {
    const category = categories.find(c => c.name === categoryName);
    if (!category) return;
    
    // 移除已存在的颜色选择器
    const existingPicker = document.getElementById('color-picker');
    if (existingPicker) {
        existingPicker.remove();
    }
    
    // 创建颜色选择器
    const picker = document.createElement('div');
    picker.id = 'color-picker';
    picker.className = 'color-picker';
    
    // 8种推荐颜色
    const recommendedColors = [
        { color: '#0078D7', name: '标准蓝' },
        { color: '#28A745', name: '自然绿' },
        { color: '#FFC107', name: '活力黄' },
        { color: '#DC3545', name: '热情红' },
        { color: '#6F42C1', name: '优雅紫' },
        { color: '#FD7E14', name: '温暖橙' },
        { color: '#20C997', name: '清新青' },
        { color: '#6C757D', name: '中性灰' }
    ];
    
    // 添加颜色选项
    recommendedColors.forEach(item => {
        const colorOption = document.createElement('div');
        colorOption.className = 'color-option';
        colorOption.style.backgroundColor = item.color;
        colorOption.title = item.name;
        colorOption.onclick = () => {
            category.color = item.color;
            renderCategoryGrid();
            saveCategories();
            picker.remove();
        };
        picker.appendChild(colorOption);
    });
    
    // 添加自定义颜色输入选项
    const customOption = document.createElement('div');
    customOption.className = 'color-option custom';
    customOption.title = '自定义颜色';
    customOption.innerHTML = '+';
    customOption.onclick = () => {
        const newColor = prompt('请输入颜色值 (例如: #FF5733 或 rgb(255, 87, 51)):', category.color);
        
        if (newColor !== null) { // 用户没有点击取消
            // 简单验证颜色值格式
            if (/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(newColor) || /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/.test(newColor)) {
                category.color = newColor;
                renderCategoryGrid();
                saveCategories();
                picker.remove();
            } else {
                alert('颜色值格式不正确，请输入有效的十六进制颜色值 (#FF5733) 或 RGB 颜色值 (rgb(255, 87, 51))');
            }
        }
    };
    picker.appendChild(customOption);
    
    // 将选择器添加到页面
    document.body.appendChild(picker);
    
    // 点击其他地方关闭选择器
    const closePicker = (e) => {
        if (!picker.contains(e.target)) {
            picker.remove();
            document.removeEventListener('click', closePicker);
        }
    };
    setTimeout(() => {
        document.addEventListener('click', closePicker);
    }, 100);
}

// 自定义确认框
function showCustomConfirm(title, message, confirmText = '确定', cancelText = '取消', isDanger = false) {
    return new Promise((resolve) => {
        // 移除已存在的确认框
        const existingConfirm = document.querySelector('.custom-confirm');
        if (existingConfirm) {
            existingConfirm.remove();
        }
        
        // 创建确认框元素
        const confirmDiv = document.createElement('div');
        confirmDiv.className = 'custom-confirm';
        
        confirmDiv.innerHTML = `
            <div class="confirm-dialog">
                <div class="confirm-title">${title}</div>
                <div class="confirm-message">${message}</div>
                <div class="confirm-buttons">
                    <button class="confirm-btn confirm-btn-cancel">${cancelText}</button>
                    <button class="confirm-btn ${isDanger ? 'confirm-btn-danger' : 'confirm-btn-confirm'}">${confirmText}</button>
                </div>
            </div>
        `;
        
        // 添加到页面
        document.body.appendChild(confirmDiv);
        
        // 触发显示动画
        setTimeout(() => {
            confirmDiv.classList.add('show');
        }, 10);
        
        // 绑定按钮事件
        const cancelBtn = confirmDiv.querySelector('.confirm-btn-cancel');
        const confirmBtn = confirmDiv.querySelector('.confirm-btn-confirm, .confirm-btn-danger');
        
        cancelBtn.addEventListener('click', () => {
            confirmDiv.classList.remove('show');
            setTimeout(() => {
                confirmDiv.remove();
            }, 200);
            resolve(false);
        });
        
        confirmBtn.addEventListener('click', () => {
            confirmDiv.classList.remove('show');
            setTimeout(() => {
                confirmDiv.remove();
            }, 200);
            resolve(true);
        });
        
        // 点击背景关闭
        confirmDiv.addEventListener('click', (e) => {
            if (e.target === confirmDiv) {
                confirmDiv.classList.remove('show');
                setTimeout(() => {
                    confirmDiv.remove();
                }, 200);
                resolve(false);
            }
        });
    });
}

// 删除分类
function deleteCategory(categoryName) {
    // 将使用该分类的任务重新分配给第一个分类
    const firstCategory = categories.find(c => c.name !== '+' && c.name !== categoryName);
    tasksData.forEach(task => {
        if (task.category === categoryName) {
            if (firstCategory) {
                task.category = firstCategory.name;
            } else {
                delete task.category; // 如果没有其他分类，则删除分类属性
            }
        }
    });
    
    // 删除分类
    categories = categories.filter(c => c.name !== categoryName);
    renderCategoryGrid();
    // 保存任务数据和分类数据
    saveTasks(tasksData);
    saveCategories();
}

// 显示分类抽屉
function showCategoryDrawer(taskName, category, targetDate, event) {
    currentTaskInfo = {
        name: taskName,
        category: category,
        targetDate: targetDate
    };
    const drawer = document.getElementById('category-drawer');
    const options = document.getElementById('category-options');
    
    if (!drawer || !options) return;
    
    // 渲染分类选项
    options.innerHTML = '';
    
    categories.forEach(category => {
        if (category.name !== '+') {
            const option = document.createElement('div');
            option.className = 'category-option';
            option.style.backgroundColor = category.color;
            option.dataset.categoryName = category.name;
            option.title = category.name;
            
            option.addEventListener('click', () => {
                selectCategoryForTask(category.name);
            });
            
            options.appendChild(option);
        }
    });
    
    // 移除删除选项，改为在任务条上直接显示删除图标
    // 删除选项已移除，用户可以直接点击任务条上的删除图标删除任务
    
    // 设置抽屉位置和宽度：从任务条下方弹出，宽度对应任务条
    if (event) {
        const taskElement = event.target.closest('.task-item');
        if (taskElement) {
            const rect = taskElement.getBoundingClientRect();
            drawer.style.left = rect.left + 'px';
            drawer.style.top = (rect.bottom + 5) + 'px'; // 任务条下方5px处弹出
            drawer.style.width = rect.width + 'px'; // 宽度对应任务条
        }
    }
    
    // 显示抽屉
    drawer.classList.add('show');
    
    // 点击其他地方关闭抽屉
    setTimeout(() => {
        document.addEventListener('click', closeCategoryDrawerOnClick);
    }, 100);
}

// 关闭分类抽屉
function closeCategoryDrawer() {
    const drawer = document.getElementById('category-drawer');
    if (drawer) {
        drawer.classList.remove('show');
    }
    document.removeEventListener('click', closeCategoryDrawerOnClick);
    currentTaskInfo = null;
}

// 点击其他地方关闭抽屉
function closeCategoryDrawerOnClick(e) {
    const drawer = document.getElementById('category-drawer');
    if (drawer && !drawer.contains(e.target)) {
        closeCategoryDrawer();
    }
}

// 为任务选择分类
function selectCategoryForTask(categoryName) {
    if (!currentTaskInfo) return;
    
    const task = tasksData.find(t => 
        t.name === currentTaskInfo.name && 
        t.category === currentTaskInfo.category && 
        t.targetDate === currentTaskInfo.targetDate
    );
    if (task) {
        task.category = categoryName;
        saveTasks(tasksData);
        // 重新渲染当前选中日期的任务列表
        const selectedDayElement = document.querySelector('.day-cell.selected-day');
        if (selectedDayElement) {
            const dayNumber = parseInt(selectedDayElement.querySelector('span').innerText);
            const selectedDate = new Date(currentDisplayMonth.getFullYear(), currentDisplayMonth.getMonth(), dayNumber);
            renderDailyTasks(selectedDate);
        }
        renderDashboardData();
        // 实时刷新统计图
        if (!isTargetView) {
            renderCharts();
        }
    }
    
    closeCategoryDrawer();
}

// 删除任务
function deleteTask(taskName, category, targetDate) {
    // 找到要删除的任务索引
    const taskIndex = tasksData.findIndex(t => 
        t.name === taskName && 
        t.category === category && 
        t.targetDate === targetDate
    );
    
    if (taskIndex !== -1) {
        // 删除任务
        tasksData.splice(taskIndex, 1);
        saveTasks(tasksData);
        
        // 重新渲染当前选中日期的任务列表
        const selectedDayElement = document.querySelector('.day-cell.selected-day');
        if (selectedDayElement) {
            const dayNumber = parseInt(selectedDayElement.querySelector('span').innerText);
            const selectedDate = new Date(currentDisplayMonth.getFullYear(), currentDisplayMonth.getMonth(), dayNumber);
            renderDailyTasks(selectedDate);
        }
        
        // 重新渲染看板数据
        renderDashboardData();
        
        // 重新渲染日历
        renderCalendar();
    }
}

// 置顶当前任务
function pinCurrentTask() {
    if (!currentTaskInfo) return;
    
    const taskIndex = tasksData.findIndex(t => 
        t.name === currentTaskInfo.name && 
        t.category === currentTaskInfo.category && 
        t.targetDate === currentTaskInfo.targetDate
    );
    if (taskIndex !== -1) {
        // 将任务移到数组开头
        const [task] = tasksData.splice(taskIndex, 1);
        tasksData.unshift(task);
        saveTasks(tasksData);
        
        // 重新渲染当前选中日期的任务列表
        const selectedDayElement = document.querySelector('.day-cell.selected-day');
        if (selectedDayElement) {
            const dayNumber = parseInt(selectedDayElement.querySelector('span').innerText);
            const selectedDate = new Date(currentDisplayMonth.getFullYear(), currentDisplayMonth.getMonth(), dayNumber);
            renderDailyTasks(selectedDate);
        }
        renderDashboardData();
    }
    
    closeCategoryDrawer();
}

// 切换任务置顶状态
function toggleTaskPin(taskName, category, targetDate, event) {
    // 阻止事件冒泡，避免触发选择日期功能
    event.stopPropagation();
    
    const taskIndex = tasksData.findIndex(t => 
        t.name === taskName && 
        t.category === category && 
        t.targetDate === targetDate
    );
    if (taskIndex !== -1) {
        // 切换置顶状态
        const wasPinned = tasksData[taskIndex].pinned;
        tasksData[taskIndex].pinned = !wasPinned;
        
        if (tasksData[taskIndex].pinned) {
            // 置顶：将任务移到数组开头
            const [task] = tasksData.splice(taskIndex, 1);
            tasksData.unshift(task);
        } else {
            // 取消置顶：将任务移到已置顶任务的末尾，或保持当前位置
            if (wasPinned) {
                const [task] = tasksData.splice(taskIndex, 1);
                // 找到第一个非置顶任务的位置
                let insertIndex = 0;
                while (insertIndex < tasksData.length && tasksData[insertIndex].pinned) {
                    insertIndex++;
                }
                tasksData.splice(insertIndex, 0, task);
            }
        }
        
        saveTasks(tasksData);
        renderDashboardData();
    }
}

// --- 自定义时段选择器 ---

// 显示自定义时段选择器
function showCustomRangeModal() {
    const modal = document.getElementById('custom-range-modal');
    const startDateInput = document.getElementById('custom-start-date');
    const endDateInput = document.getElementById('custom-end-date');
    
    // 设置默认值为本周
    const { start, end } = getDateRange('week');
    startDateInput.value = start.toISOString().split('T')[0];
    endDateInput.value = end.toISOString().split('T')[0];
    
    modal.style.display = 'flex';
}

// 绑定自定义时段选择器事件
function bindCustomRangeListeners() {
    const modal = document.getElementById('custom-range-modal');
    const closeBtn = document.getElementById('close-range-modal-btn');
    const applyBtn = document.getElementById('apply-custom-range-btn');
    
    // 关闭按钮
    closeBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });
    
    // 应用按钮
    applyBtn.addEventListener('click', () => {
        const startDateInput = document.getElementById('custom-start-date');
        const endDateInput = document.getElementById('custom-end-date');
        
        if (startDateInput.value && endDateInput.value) {
            customStartDate = startDateInput.value;
            customEndDate = endDateInput.value;
            
            // 验证日期范围
            if (new Date(customStartDate) > new Date(customEndDate)) {
                alert('开始日期不能晚于结束日期！');
                return;
            }
            
            // 更新当前范围
            currentChartRange = 'custom';
            
            // 更新按钮状态
            document.querySelectorAll('.range-btn').forEach(b => b.classList.remove('active'));
            document.getElementById('custom-range-btn').classList.add('active');
            
            // 关闭模态框
            modal.style.display = 'none';
            
            // 重新渲染图表
            renderCharts();
        } else {
            alert('请选择开始和结束日期！');
        }
    });
    
    // 点击背景关闭
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}