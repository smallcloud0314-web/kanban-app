const STORAGE_KEY = "minimal_todo_tasks_v1";

const VALID_STATUSES = ["todo", "process", "done"];
const VALID_PRIORITIES = ["high", "medium", "low"];

const PRIORITY_LABELS = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const PRIORITY_ORDER = {
  high: 0,
  medium: 1,
  low: 2,
};

const CATEGORY_LABELS = {
  work: "工作",
  life: "生活",
};

let tasks = loadTasks();
let currentFilter = "all";
let draggedTaskId = null;

const todoForm = document.getElementById("todo-form");
const taskInput = document.getElementById("task-input");
const assigneeInput = document.getElementById("assignee-input");
const taskSummary = document.getElementById("task-summary");
const filterTabs = document.querySelectorAll(".filter-tab");
const boardColumns = document.querySelectorAll(".board-column");

function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeStatus(item) {
  if (VALID_STATUSES.includes(item.status)) {
    return item.status;
  }
  return item.completed ? "done" : "todo";
}

function normalizePriority(priority) {
  return VALID_PRIORITIES.includes(priority) ? priority : "medium";
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.title === "string")
      .map((item) => ({
        id: typeof item.id === "string" ? item.id : generateId(),
        title: item.title,
        assignee: typeof item.assignee === "string" ? item.assignee : "",
        category: item.category === "life" ? "life" : "work",
        priority: normalizePriority(item.priority),
        status: normalizeStatus(item),
        createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      }));
  } catch (err) {
    console.warn("無法讀取本地儲存資料：", err);
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (err) {
    console.warn("無法寫入本地儲存資料：", err);
  }
}

function addTask(title, category, assignee, priority) {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) return;

  const newTask = {
    id: generateId(),
    title: trimmedTitle,
    assignee: (assignee || "").trim(),
    category: category === "life" ? "life" : "work",
    priority: normalizePriority(priority),
    status: "todo",
    createdAt: Date.now(),
  };

  tasks.unshift(newTask);
  saveTasks();
  render();
}

function moveTask(id, targetStatus) {
  if (!VALID_STATUSES.includes(targetStatus)) return;
  const target = tasks.find((task) => task.id === id);
  if (!target || target.status === targetStatus) return;

  target.status = targetStatus;
  saveTasks();
  render();
}

function deleteTask(id) {
  tasks = tasks.filter((task) => task.id !== id);
  saveTasks();
  render();
}

function setFilter(filter) {
  currentFilter = filter;
  render();
}

function getFilteredTasks() {
  if (currentFilter === "all") return tasks;
  return tasks.filter((task) => task.category === currentFilter);
}

function clearDragHighlights() {
  boardColumns.forEach((column) => column.classList.remove("is-drag-over"));
}

function createTaskCard(task) {
  const card = document.createElement("article");
  card.className = task.status === "done" ? "task-card is-done" : "task-card";
  card.draggable = true;
  card.dataset.id = task.id;
  card.setAttribute("role", "listitem");

  card.addEventListener("dragstart", (event) => {
    draggedTaskId = task.id;
    card.classList.add("is-dragging");
    if (event.dataTransfer) {
      event.dataTransfer.setData("text/plain", task.id);
      event.dataTransfer.effectAllowed = "move";
    }
  });

  card.addEventListener("dragend", () => {
    draggedTaskId = null;
    card.classList.remove("is-dragging");
    clearDragHighlights();
  });

  const header = document.createElement("div");
  header.className = "task-card-header";

  const titleEl = document.createElement("span");
  titleEl.className = "task-title";
  titleEl.textContent = task.title;

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "delete-btn";
  deleteBtn.textContent = "×";
  deleteBtn.setAttribute("aria-label", `刪除「${task.title}」`);
  deleteBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    deleteTask(task.id);
  });

  header.appendChild(titleEl);
  header.appendChild(deleteBtn);

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const priority = normalizePriority(task.priority);
  const priorityBadge = document.createElement("span");
  priorityBadge.className = `badge badge-priority-${priority}`;
  priorityBadge.textContent = PRIORITY_LABELS[priority];
  meta.appendChild(priorityBadge);

  const categoryBadge = document.createElement("span");
  categoryBadge.className = `badge badge-${task.category}`;
  categoryBadge.textContent = CATEGORY_LABELS[task.category] || "工作";
  meta.appendChild(categoryBadge);

  if (task.assignee) {
    const assigneeBadge = document.createElement("span");
    assigneeBadge.className = "badge badge-assignee";
    assigneeBadge.textContent = task.assignee;
    meta.appendChild(assigneeBadge);
  }

  card.appendChild(header);
  card.appendChild(meta);

  return card;
}

function setupDropZones() {
  boardColumns.forEach((column) => {
    const targetStatus = column.dataset.status;

    column.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
      column.classList.add("is-drag-over");
    });

    column.addEventListener("dragleave", (event) => {
      if (!column.contains(event.relatedTarget)) {
        column.classList.remove("is-drag-over");
      }
    });

    column.addEventListener("drop", (event) => {
      event.preventDefault();
      clearDragHighlights();
      const droppedId = event.dataTransfer?.getData("text/plain") || draggedTaskId;
      draggedTaskId = null;
      if (droppedId) {
        moveTask(droppedId, targetStatus);
      }
    });
  });
}

function render() {
  const remainingCount = tasks.filter((task) => task.status !== "done").length;
  taskSummary.textContent = `${remainingCount} 項待處理`;

  filterTabs.forEach((tab) => {
    const isActive = tab.dataset.filter === currentFilter;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-pressed", String(isActive));
  });

  const filtered = getFilteredTasks();

  VALID_STATUSES.forEach((status) => {
    const dropzone = document.querySelector(`[data-dropzone="${status}"]`);
    const countEl = document.querySelector(`[data-count-for="${status}"]`);
    if (!dropzone || !countEl) return;

    const columnTasks = filtered
      .filter((task) => task.status === status)
      .sort((a, b) => {
        const diff =
          PRIORITY_ORDER[normalizePriority(a.priority)] -
          PRIORITY_ORDER[normalizePriority(b.priority)];
        if (diff !== 0) return diff;
        return b.createdAt - a.createdAt;
      });
    countEl.textContent = String(columnTasks.length);
    dropzone.replaceChildren();

    if (columnTasks.length === 0) {
      const empty = document.createElement("div");
      empty.className = "column-empty";
      empty.textContent = "拖曳任務至此";
      dropzone.appendChild(empty);
    } else {
      const fragment = document.createDocumentFragment();
      columnTasks.forEach((task) => fragment.appendChild(createTaskCard(task)));
      dropzone.appendChild(fragment);
    }
  });
}

todoForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const selectedCategory = todoForm.querySelector('input[name="category"]:checked')?.value || "work";
  const selectedPriority = todoForm.querySelector('input[name="priority"]:checked')?.value || "medium";
  addTask(taskInput.value, selectedCategory, assigneeInput.value, selectedPriority);
  taskInput.value = "";
  assigneeInput.value = "";
  taskInput.focus();
});

filterTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    setFilter(tab.dataset.filter);
  });
});

setupDropZones();
render();
