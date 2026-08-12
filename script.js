const taskForm = document.getElementById('task-form');
const taskInput = document.getElementById('task-input');
const taskList = document.getElementById('task-list');
const timerModeEl = document.getElementById('timer-mode');
const timerValueEl = document.getElementById('timer-value');
const timerStatusEl = document.getElementById('timer-status');
const startPauseButton = document.getElementById('start-pause');
const resetButton = document.getElementById('reset-timer');
const enableNotificationsButton = document.getElementById('enable-notifications');
const notificationStatus = document.getElementById('notification-status');
const taskDeadlineInput = document.getElementById('task-deadline');
const taskPrioritySelect = document.getElementById('task-priority');
const taskExportButton = document.getElementById('export-tasks');
const taskImportButton = document.getElementById('import-tasks');
const importFileInput = document.getElementById('import-file');
const themeToggleButton = document.getElementById('theme-toggle');
const timerProgressBar = document.getElementById('timer-progress-bar');
const workMinutesInput = document.getElementById('work-minutes');
const shortMinutesInput = document.getElementById('short-minutes');
const longMinutesInput = document.getElementById('long-minutes');
const modeButtons = document.querySelectorAll('.mode-button');

let tasks = [];
let timer = {
  mode: 'work',
  remainingSeconds: 25 * 60,
  isRunning: false,
  intervalId: null,
};
let deadlineCheckIntervalId = null;
const audioContext = new (window.AudioContext || window.webkitAudioContext)();

function loadState() {
  const savedTasks = localStorage.getItem('todoTasks');
  const savedTimer = localStorage.getItem('pomodoroTimer');

  if (savedTasks) {
    try {
      tasks = JSON.parse(savedTasks);
    } catch (error) {
      tasks = [];
    }
  }

  if (savedTimer) {
    try {
      const parsed = JSON.parse(savedTimer);
      timer = { ...timer, ...parsed };
    } catch (error) {
      // ignore corrupted data
    }
  }
}

function saveState() {
  localStorage.setItem('todoTasks', JSON.stringify(tasks));
  localStorage.setItem('pomodoroTimer', JSON.stringify({
    mode: timer.mode,
    remainingSeconds: timer.remainingSeconds,
    isRunning: timer.isRunning,
  }));
  localStorage.setItem('themeMode', document.documentElement.dataset.theme || 'dark');
}

function renderTasks() {
  taskList.innerHTML = '';
  if (tasks.length === 0) {
    const empty = document.createElement('li');
    empty.textContent = 'No tasks yet. Add a new task to get started.';
    empty.className = 'task-item';
    empty.style.opacity = '0.75';
    taskList.appendChild(empty);
    return;
  }

  tasks.forEach((task, index) => {
    const item = document.createElement('li');
    item.className = 'task-item';

    const details = document.createElement('div');
    details.className = 'task-details';

    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    checkbox.addEventListener('change', () => {
      tasks[index].completed = checkbox.checked;
      saveState();
      renderTasks();
    });

    const text = document.createElement('span');
    text.textContent = task.text;
    if (task.completed) {
      text.classList.add('completed');
    }

    label.appendChild(checkbox);
    label.appendChild(text);
    details.appendChild(label);

    if (task.deadline) {
      const deadline = document.createElement('span');
      deadline.className = 'task-deadline';
      const deadlineDate = new Date(task.deadline);
      const now = new Date();
      const isOverdue = !task.completed && deadlineDate < now;
      deadline.textContent = `Due: ${formatDeadline(task.deadline)}`;
      if (isOverdue) {
        deadline.textContent += ' • Overdue';
        deadline.classList.add('overdue');
      }
      details.appendChild(deadline);
    }

if (task.priority) {
      const priorityBadge = document.createElement('span');
      priorityBadge.className = `task-priority ${task.priority.toLowerCase()}`;
      priorityBadge.textContent = task.priority;
      details.appendChild(priorityBadge);
    }

    const removeButton = document.createElement('button');
    removeButton.textContent = 'Remove';
    removeButton.addEventListener('click', () => {
      tasks.splice(index, 1);
      saveState();
      renderTasks();
    });

    item.appendChild(details);
    item.appendChild(removeButton);
    taskList.appendChild(item);
  });
  updateStats();
}

function addTask(text, deadline) {
  if (!text.trim()) return;
  tasks.push({
    text: text.trim(),
    completed: false,
    deadline: deadline || null,
    deadlineNotified: false,
    priority: taskPrioritySelect.value || 'Normal',
  });
  taskInput.value = '';
  taskDeadlineInput.value = '';
  taskPrioritySelect.value = 'Normal';
  saveState();
  renderTasks();
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${remainder.toString().padStart(2, '0')}`;
}

function formatDeadline(deadline) {
  const date = new Date(deadline);
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function playBeep() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = 880;
  gain.gain.value = 0.12;

  oscillator.connect(gain);
  gain.connect(audioContext.destination);

  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.22);
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.className = 'toast';
  }, 4000);
}

function showNotification(title, body) {
  if (!('Notification' in window)) {
    showToast('Browser notifications not supported.');
    notificationStatus.textContent = 'Notifications unsupported by browser';
    return;
  }

  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body, silent: false });
    } catch (error) {
      showToast('Unable to show system notification.');
      console.warn('Notification failed:', error);
    }
    return;
  }

  if (Notification.permission === 'default') {
    requestNotificationPermission().then((permission) => {
      updateNotificationButton();
      if (permission === 'granted') {
        try {
          new Notification(title, { body, silent: false });
        } catch (error) {
          showToast('Unable to show system notification.');
          console.warn('Notification failed:', error);
        }
      } else {
        showToast('Allow notifications to receive timer alerts.');
      }
    });
    return;
  }

  showToast('Notification permission denied.');
  notificationStatus.textContent = 'Notification permission denied';
}

function requestNotificationPermission() {
  if (!('Notification' in window)) {
    return Promise.resolve('unsupported');
  }
  if (Notification.permission === 'default') {
    return Notification.requestPermission().then((permission) => {
      updateNotificationButton();
      return permission;
    });
  }
  updateNotificationButton();
  return Promise.resolve(Notification.permission);
}

function updateNotificationButton() {
  if (!('Notification' in window)) {
    enableNotificationsButton.textContent = 'Browser alerts unavailable';
    notificationStatus.textContent = 'Notifications not supported in this browser.';
    return;
  }

  if (Notification.permission === 'granted') {
    enableNotificationsButton.textContent = 'Alerts enabled';
    notificationStatus.textContent = 'Notification permission granted';
  } else if (Notification.permission === 'denied') {
    enableNotificationsButton.textContent = 'Enable Alerts';
    notificationStatus.textContent = 'Notification permission denied';
  } else {
    enableNotificationsButton.textContent = 'Enable Alerts';
    notificationStatus.textContent = 'Notification permission not requested';
  }
}

function loadTheme() {
  const savedTheme = localStorage.getItem('themeMode') || 'dark';
  document.documentElement.dataset.theme = savedTheme;
  themeToggleButton.textContent = savedTheme === 'dark' ? 'Light mode' : 'Dark mode';
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  themeToggleButton.textContent = next === 'dark' ? 'Light mode' : 'Dark mode';
  saveState();
}

function getModeLength(mode) {
  if (mode === 'work') return Number(workMinutesInput.value) * 60;
  if (mode === 'short') return Number(shortMinutesInput.value) * 60;
  if (mode === 'long') return Number(longMinutesInput.value) * 60;
  return 25 * 60;
}

function updateTimerDisplay() {
  timerModeEl.textContent = timer.mode === 'work' ? 'Work' : timer.mode === 'short' ? 'Short Break' : 'Long Break';
  timerValueEl.textContent = formatTime(timer.remainingSeconds);
  timerStatusEl.textContent = timer.isRunning ? 'Running' : 'Paused';
  startPauseButton.textContent = timer.isRunning ? 'Pause' : 'Start';

  const duration = getModeLength(timer.mode);
  const progress = duration > 0 ? ((duration - timer.remainingSeconds) / duration) * 100 : 0;
  timerProgressBar.style.width = `${progress}%`;

  modeButtons.forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === timer.mode);
  });
}

function switchMode(mode) {
  timer.mode = mode;
  timer.remainingSeconds = getModeLength(mode);
  timer.isRunning = false;
  clearInterval(timer.intervalId);
  timer.intervalId = null;
  updateTimerDisplay();
  saveState();
}

function tick() {
  if (!timer.isRunning) return;
  timer.remainingSeconds -= 1;
  if (timer.remainingSeconds <= 0) {
    timer.remainingSeconds = 0;
    timer.isRunning = false;
    clearInterval(timer.intervalId);
    timer.intervalId = null;
    timerStatusEl.textContent = 'Finished';
    playBeep();
    showNotification('Pomodoro complete', `Your ${timer.mode === 'work' ? 'work' : timer.mode === 'short' ? 'short break' : 'long break'} session has ended.`);
  }
  updateTimerDisplay();
  saveState();
}

function startPauseTimer() {
  if (Notification.permission === 'default') {
    requestNotificationPermission();
  }

  if (timer.isRunning) {
    timer.isRunning = false;
    clearInterval(timer.intervalId);
    timer.intervalId = null;
  } else {
    if (timer.remainingSeconds <= 0) {
      timer.remainingSeconds = getModeLength(timer.mode);
    }
    timer.isRunning = true;
    timer.intervalId = setInterval(tick, 1000);
  }
  audioContext.resume();
  updateTimerDisplay();
  saveState();
}

function resetTimer() {
  timer.remainingSeconds = getModeLength(timer.mode);
  timer.isRunning = false;
  clearInterval(timer.intervalId);
  timer.intervalId = null;
  updateTimerDisplay();
  saveState();
}

window.addEventListener('beforeunload', () => {
  saveState();
});

taskForm.addEventListener('submit', (event) => {
  event.preventDefault();
  addTask(taskInput.value, taskDeadlineInput.value);
});

taskExportButton.addEventListener('click', () => {
  const data = JSON.stringify(tasks, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `focusflow-tasks-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
});

taskImportButton.addEventListener('click', () => {
  importFileInput.click();
});

importFileInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  try {
    const importedTasks = JSON.parse(text);
    if (Array.isArray(importedTasks)) {
      tasks = importedTasks.map((task) => ({
        text: String(task.text || ''),
        completed: Boolean(task.completed),
        deadline: task.deadline || null,
        deadlineNotified: Boolean(task.deadlineNotified),
        priority: task.priority || 'Normal',
      }));
      saveState();
      renderTasks();
      alert('Tasks imported successfully.');
    } else {
      alert('Invalid task file format.');
    }
  } catch (error) {
    alert('Unable to import tasks. Please use a valid JSON file.');
  }
  event.target.value = '';
});

themeToggleButton.addEventListener('click', toggleTheme);

function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const overdue = tasks.filter((task) => task.deadline && !task.completed && new Date(task.deadline) < new Date()).length;

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-completed').textContent = completed;
  document.getElementById('stat-overdue').textContent = overdue;
}

modeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    switchMode(button.dataset.mode);
  });
});

workMinutesInput.addEventListener('change', () => {
  if (timer.mode === 'work') resetTimer();
  saveState();
});
shortMinutesInput.addEventListener('change', () => {
  if (timer.mode === 'short') resetTimer();
  saveState();
});
longMinutesInput.addEventListener('change', () => {
  if (timer.mode === 'long') resetTimer();
  saveState();
});

startPauseButton.addEventListener('click', startPauseTimer);
resetButton.addEventListener('click', resetTimer);
enableNotificationsButton.addEventListener('click', async () => {
  await requestNotificationPermission();
  updateNotificationButton();
  audioContext.resume();
});

function checkDeadlines() {
  const now = new Date();
  let stateChanged = false;
  tasks.forEach((task) => {
    if (task.deadline && !task.completed && !task.deadlineNotified) {
      const deadlineDate = new Date(task.deadline);
      if (deadlineDate <= now) {
        task.deadlineNotified = true;
        showNotification('Task due now', task.text);
        playBeep();
        stateChanged = true;
      }
    }
  });
  if (stateChanged) {
    saveState();
    renderTasks();
  }
}

loadState();
loadTheme();
renderTasks();
updateTimerDisplay();
updateNotificationButton();
checkDeadlines();
if (deadlineCheckIntervalId) {
  clearInterval(deadlineCheckIntervalId);
}
deadlineCheckIntervalId = setInterval(checkDeadlines, 60000);
if (timer.isRunning) {
  timer.intervalId = setInterval(tick, 1000);
}
