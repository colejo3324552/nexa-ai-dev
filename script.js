
// ================================================
// NEXA AI - MAIN FRONTEND SCRIPT
// ================================================

// --------------------------------
// ELEMENTS
// --------------------------------

const chatArea = document.getElementById("chatArea");
const messagesContainer = document.getElementById("messages");
const welcome = document.getElementById("welcome");
const form = document.getElementById("chatForm");
const input = document.getElementById("userInput");
const sendButton = document.getElementById("sendButton");

const sidebar = document.getElementById("sidebar");
const newChatButton = document.getElementById("newChat");
const menuButton = document.getElementById("menuButton");
const closeSidebar = document.getElementById("closeSidebar");
const overlay = document.getElementById("overlay");
const chatHistory = document.getElementById("chatHistory");

// --------------------------------
// SETTINGS
// --------------------------------

const STORAGE_KEY = "nexa_chat_history";
const CURRENT_CHAT_KEY = "nexa_current_chat";

const MAX_CHATS = 100;
const MAX_TITLE_LENGTH = 42;

const TYPING_SPEED = 5;
const CHARACTERS_PER_STEP = 8;

// --------------------------------
// STATE
// --------------------------------

let conversation = [];
let chats = [];
let currentChatId = null;
let busy = false;

// --------------------------------
// STORAGE
// --------------------------------

function createId() {
    if (window.crypto && crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return (
        Date.now().toString(36) +
        Math.random().toString(36).slice(2)
    );
}

function cleanStoredMessage(message) {
    if (
        !message ||
        !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string"
    ) {
        return null;
    }

    const clean = {
        role: message.role,
        content: message.content
    };

    if (
        message.role === "assistant" &&
        Array.isArray(message.sources)
    ) {
        clean.sources = message.sources
            .filter(source =>
                source &&
                typeof source.title === "string" &&
                typeof source.url === "string"
            )
            .map(source => ({
                title: source.title.slice(0, 200),
                url: source.url
            }))
            .filter(source => {
                try {
                    const url = new URL(source.url);
                    return ["http:", "https:"].includes(url.protocol);
                } catch {
                    return false;
                }
            });
    }

    return clean;
}

function loadChats() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];

        if (!Array.isArray(parsed)) {
            chats = [];
            return;
        }

        chats = parsed
            .filter(chat =>
                chat &&
                typeof chat.id === "string" &&
                typeof chat.title === "string" &&
                Array.isArray(chat.messages)
            )
            .map(chat => ({
                id: chat.id,
                title: chat.title.trim() || "New chat",
                messages: chat.messages
                    .map(cleanStoredMessage)
                    .filter(Boolean),
                updatedAt: Number(chat.updatedAt) || Date.now()
            }))
            .slice(0, MAX_CHATS);

    } catch (error) {
        console.error("Could not load chat history:", error);
        chats = [];
    }
}

function saveChats() {
    try {
        chats.sort(
            (a, b) => b.updatedAt - a.updatedAt
        );

        chats = chats.slice(0, MAX_CHATS);

        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(chats)
        );

        if (currentChatId) {
            localStorage.setItem(
                CURRENT_CHAT_KEY,
                currentChatId
            );
        } else {
            localStorage.removeItem(CURRENT_CHAT_KEY);
        }

        renderHistory();

    } catch (error) {
        console.error("Could not save chat history:", error);
    }
}

function createChat() {
    const chat = {
        id: createId(),
        title: "New chat",
        messages: [],
        updatedAt: Date.now()
    };

    chats.unshift(chat);

    currentChatId = chat.id;
    conversation = [];

    saveChats();

    return chat;
}

function getCurrentChat() {
    return chats.find(chat => chat.id === currentChatId);
}

function updateCurrentChat() {
    const chat = getCurrentChat();

    if (!chat) return;

    chat.messages = conversation.map(message => ({
        ...message
    }));

    const firstUserMessage = conversation.find(
        message => message.role === "user"
    );

    if (firstUserMessage && chat.title === "New chat") {
        let title = firstUserMessage.content
            .replace(/\s+/g, " ")
            .trim();

        if (title.length > MAX_TITLE_LENGTH) {
            title = title.slice(0, MAX_TITLE_LENGTH).trim() + "...";
        }

        chat.title = title || "New chat";
    }

    chat.updatedAt = Date.now();

    saveChats();
}

// --------------------------------
// CHAT HISTORY
// --------------------------------

function renderHistory() {
    if (!chatHistory) return;

    chatHistory.innerHTML = "";

    if (chats.length === 0) {
        const empty = document.createElement("div");

        empty.className = "history-empty";
        empty.textContent = "Your conversations will appear here.";

        chatHistory.appendChild(empty);
        return;
    }

    const sortedChats = [...chats].sort(
        (a, b) => b.updatedAt - a.updatedAt
    );

    sortedChats.forEach(chat => {
        const item = document.createElement("div");

        item.className = "history-item";

        if (chat.id === currentChatId) {
            item.classList.add("active");
        }

        const openButton = document.createElement("button");

        openButton.type = "button";
        openButton.className = "history-open";
        openButton.textContent = chat.title || "New chat";
        openButton.title = chat.title || "New chat";
        openButton.dataset.action = "open";
        openButton.dataset.id = chat.id;

        const actions = document.createElement("div");

        actions.className = "history-actions";

        const renameButton = document.createElement("button");

        renameButton.type = "button";
        renameButton.className = "history-action";
        renameButton.textContent = "✎";
        renameButton.title = "Rename chat";
        renameButton.setAttribute("aria-label", "Rename chat");
        renameButton.dataset.action = "rename";
        renameButton.dataset.id = chat.id;

        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.className = "history-action delete";
        deleteButton.textContent = "×";
        deleteButton.title = "Delete chat";
        deleteButton.setAttribute("aria-label", "Delete chat");
        deleteButton.dataset.action = "delete";
        deleteButton.dataset.id = chat.id;

        actions.append(renameButton, deleteButton);
        item.append(openButton, actions);

        chatHistory.appendChild(item);
    });
}

function openChat(id) {
    if (busy) return;

    const chat = chats.find(item => item.id === id);

    if (!chat) return;

    currentChatId = chat.id;

    conversation = chat.messages
        .map(cleanStoredMessage)
        .filter(Boolean);

    renderMessages();
    saveChats();
    closeMenu();

    if (input) input.focus();
}

function renameChat(id) {
    const chat = chats.find(item => item.id === id);

    if (!chat) return;

    const newTitle = prompt(
        "Enter a new chat name:",
        chat.title
    );

    if (newTitle === null) return;

    const trimmed = newTitle.trim();

    if (!trimmed) {
        alert("The chat name cannot be empty.");
        return;
    }

    chat.title = trimmed.slice(0, 60);
    chat.updatedAt = Date.now();

    saveChats();
}

function deleteChat(id) {
    const chat = chats.find(item => item.id === id);

    if (!chat) return;

    const confirmed = confirm(`Delete "${chat.title}"?`);

    if (!confirmed) return;

    chats = chats.filter(item => item.id !== id);

    if (currentChatId === id) {
        currentChatId = null;
        conversation = [];

        if (chats.length > 0) {
            const nextChat = [...chats].sort(
                (a, b) => b.updatedAt - a.updatedAt
            )[0];

            currentChatId = nextChat.id;

            conversation = nextChat.messages
                .map(cleanStoredMessage)
                .filter(Boolean);
        }

        renderMessages();
    }

    saveChats();
}

if (chatHistory) {
    chatHistory.addEventListener("click", event => {
        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (action === "open") {
            openChat(id);
        } else if (action === "rename") {
            renameChat(id);
        } else if (action === "delete") {
            deleteChat(id);
        }
    });
}

// --------------------------------
// MESSAGE DISPLAY
// --------------------------------

function scrollToBottom() {
    if (!chatArea) return;

    chatArea.scrollTop = chatArea.scrollHeight;
}

function createMessageRow(role) {
    const row = document.createElement("div");

    row.className = `message ${role}`;

    if (role === "assistant") {
        const avatar = document.createElement("div");

        avatar.className = "message-avatar";
        avatar.textContent = "N";

        row.appendChild(avatar);
    }

    return row;
}

function addSources(container, sources) {
    if (!Array.isArray(sources) || sources.length === 0) {
        return;
    }

    const validSources = sources.filter(source => {
        if (!source || typeof source.url !== "string") {
            return false;
        }

        try {
            const url = new URL(source.url);

            return ["http:", "https:"].includes(url.protocol);
        } catch {
            return false;
        }
    });

    if (validSources.length === 0) return;

    const wrapper = document.createElement("div");

    wrapper.className = "message-sources";

    const heading = document.createElement("div");

    heading.className = "sources-heading";
    heading.textContent = "Sources";

    wrapper.appendChild(heading);

    validSources.forEach(source => {
        const link = document.createElement("a");

        link.className = "source-link";
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || source.url;

        wrapper.appendChild(link);
    });

    container.appendChild(wrapper);
}

// --------------------------------
// MARKDOWN + COPYABLE CONTENT
// --------------------------------

function renderInlineMarkdown(text, parent) {
    const pattern = /(\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*|_([^_\n]+)_)/g;
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parent.appendChild(
                document.createTextNode(text.slice(lastIndex, match.index))
            );
        }

        let element;

        if (match[2] && match[3]) {
            try {
                const url = new URL(match[3]);
                if (["http:", "https:"].includes(url.protocol)) {
                    element = document.createElement("a");
                    element.href = url.href;
                    element.target = "_blank";
                    element.rel = "noopener noreferrer";
                    element.textContent = match[2];
                    element.className = "nexa-inline-link";
                }
            } catch {}
        } else if (match[4]) {
            element = document.createElement("code");
            element.className = "nexa-inline-code";
            element.textContent = match[4];
        } else if (match[5] || match[6]) {
            element = document.createElement("strong");
            element.textContent = match[5] || match[6];
        } else if (match[7] || match[8]) {
            element = document.createElement("em");
            element.textContent = match[7] || match[8];
        }

        parent.appendChild(element || document.createTextNode(match[0]));
        lastIndex = pattern.lastIndex;
    }

    if (lastIndex < text.length) {
        parent.appendChild(
            document.createTextNode(text.slice(lastIndex))
        );
    }
}

function makeCopyButton(copyText) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "nexa-copy-button";
    button.textContent = "Copy";
    button.setAttribute("aria-label", "Copy content");

    button.addEventListener("click", async () => {
        const original = button.textContent;

        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(copyText);
            } else {
                const temporary = document.createElement("textarea");
                temporary.value = copyText;
                temporary.style.position = "fixed";
                temporary.style.opacity = "0";
                document.body.appendChild(temporary);
                temporary.select();
                const copied = document.execCommand("copy");
                temporary.remove();
                if (!copied) throw new Error("Copy failed");
            }

            button.textContent = "Copied!";
            button.classList.add("copied");
        } catch (error) {
            button.textContent = "Couldn't copy";
        }

        setTimeout(() => {
            button.textContent = original;
            button.classList.remove("copied");
        }, 1600);
    });

    return button;
}

function appendCopyPanel(parent, label, content, language = "") {
    const panel = document.createElement("section");
    panel.className = "nexa-copy-panel";

    const header = document.createElement("div");
    header.className = "nexa-copy-header";

    const title = document.createElement("span");
    title.className = "nexa-copy-label";
    title.textContent = label || language || "Copyable text";

    header.append(title, makeCopyButton(content));
    panel.appendChild(header);

    const pre = document.createElement("pre");
    pre.className = "nexa-copy-content";

    const code = document.createElement("code");
    if (language) code.className = `language-${language}`;
    code.textContent = content;

    pre.appendChild(code);
    panel.appendChild(pre);
    parent.appendChild(panel);
}

function renderMarkdown(content, parent) {
    const lines = String(content || "").replace(/\r\n?/g, "\n").split("\n");
    let paragraph = [];
    let list = null;
    let listType = "";
    let quoteLines = [];

    function flushParagraph() {
        if (!paragraph.length) return;
        const p = document.createElement("p");
        renderInlineMarkdown(paragraph.join(" "), p);
        parent.appendChild(p);
        paragraph = [];
    }

    function flushList() {
        if (!list) return;
        parent.appendChild(list);
        list = null;
        listType = "";
    }

    function flushQuote() {
        if (!quoteLines.length) return;
        const quote = document.createElement("blockquote");
        renderMarkdown(quoteLines.join("\n"), quote);
        parent.appendChild(quote);
        quoteLines = [];
    }

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        const copyStart = line.match(/^:::copy(?:\s+(.+))?\s*$/i);
        if (copyStart) {
            flushParagraph();
            flushList();
            flushQuote();

            const copiedLines = [];
            i++;
            while (i < lines.length && !/^:::\s*$/.test(lines[i])) {
                copiedLines.push(lines[i]);
                i++;
            }

            appendCopyPanel(
                parent,
                (copyStart[1] || "Copyable text").trim(),
                copiedLines.join("\n").trim()
            );
            continue;
        }

        const codeStart = line.match(/^```([\w+-]*)\s*$/);
        if (codeStart) {
            flushParagraph();
            flushList();
            flushQuote();

            const codeLines = [];
            i++;
            while (i < lines.length && !/^```\s*$/.test(lines[i])) {
                codeLines.push(lines[i]);
                i++;
            }

            const language = (codeStart[1] || "").toLowerCase();
            const label = language ? language.toUpperCase() : "CODE";
            appendCopyPanel(parent, label, codeLines.join("\n"), language);
            continue;
        }

        if (!line.trim()) {
            flushParagraph();
            flushList();
            flushQuote();
            continue;
        }

        const heading = line.match(/^(#{1,6})\s+(.+)$/);
        if (heading) {
            flushParagraph();
            flushList();
            flushQuote();

            const level = Math.min(heading[1].length, 4);
            const h = document.createElement(`h${level}`);
            renderInlineMarkdown(heading[2], h);
            parent.appendChild(h);
            continue;
        }

        if (/^\s*>\s?/.test(line)) {
            flushParagraph();
            flushList();
            quoteLines.push(line.replace(/^\s*>\s?/, ""));
            continue;
        } else {
            flushQuote();
        }

        const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
        const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);

        if (unordered || ordered) {
            flushParagraph();
            const type = ordered ? "ol" : "ul";

            if (!list || listType !== type) {
                flushList();
                list = document.createElement(type);
                listType = type;
            }

            const item = document.createElement("li");
            renderInlineMarkdown((unordered || ordered)[1], item);
            list.appendChild(item);
            continue;
        }

        flushList();
        paragraph.push(line.trim());
    }

    flushParagraph();
    flushList();
    flushQuote();
}

// --------------------------------
// MESSAGE ACTION BUTTONS
// --------------------------------

function addMessageActions(row, role, messageIndex = -1, failed = false) {
    const actions = document.createElement("div");
    actions.className = "nexa-message-actions";

    if (role === "user") {
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "nexa-message-action";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => openMessageEditor(messageIndex, row));
        actions.appendChild(editButton);
    }

    if (role === "assistant") {
        const retryButton = document.createElement("button");
        retryButton.type = "button";
        retryButton.className = "nexa-message-action";
        retryButton.textContent = "Retry";
        retryButton.disabled = messageIndex < 0;
        retryButton.addEventListener("click", () => {
            if (failed) retryFailedMessage(messageIndex);
            else retryAssistantMessage(messageIndex);
        });
        actions.appendChild(retryButton);

        if (!failed) {
            const reportButton = document.createElement("button");
            reportButton.type = "button";
            reportButton.className = "nexa-message-action nexa-report-action";
            reportButton.textContent = "Report";
            reportButton.addEventListener("click", () => reportMessage(messageIndex));
            actions.appendChild(reportButton);
        }
    }

    if (actions.children.length) row.appendChild(actions);
}

function addMessage(role, content, sources = [], messageIndex = -1, failed = false) {
    const row = createMessageRow(role);
    const text = document.createElement("div");

    text.className = "message-content";
    renderMarkdown(content, text);
    row.appendChild(text);

    if (role === "assistant") addSources(text, sources);
    addMessageActions(row, role, messageIndex, failed);

    messagesContainer.appendChild(row);
    scrollToBottom();
    return row;
}

function renderMessages() {
    if (!messagesContainer || !welcome) return;

    messagesContainer.innerHTML = "";

    if (conversation.length === 0) {
        welcome.style.display = "block";
        return;
    }

    welcome.style.display = "none";

    conversation.forEach((message, index) => {
        addMessage(
            message.role,
            message.content,
            message.sources || [],
            index
        );
    });

    scrollToBottom();
}

// --------------------------------
// MESSAGE ACTIONS: EDIT / RETRY / REPORT
// --------------------------------

function injectMessageActionStyles() {
    if (document.getElementById("nexaMessageActionStyles")) return;

    const style = document.createElement("style");
    style.id = "nexaMessageActionStyles";
    style.textContent = `
      .nexa-message-actions{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 2px 42px}
      .message.user .nexa-message-actions{justify-content:flex-end;margin:8px 4px 2px 0}
      .nexa-message-action{border:1px solid var(--border-color,rgba(140,140,140,.28));background:transparent;color:var(--text-secondary,var(--text-color,#888));border-radius:8px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer;transition:background .15s,border-color .15s}
      .nexa-message-action:hover{background:var(--hover-bg,rgba(140,140,140,.12));border-color:var(--accent-color,#888)}
      .nexa-message-action:disabled{opacity:.4;cursor:not-allowed}
      .nexa-report-action:hover{border-color:#d97757;color:#d97757}
      .nexa-edit-box{display:flex;flex-direction:column;gap:8px;margin:10px 0 4px 42px;max-width:min(680px,calc(100% - 48px))}
      .nexa-edit-box textarea{width:100%;min-height:90px;resize:vertical;padding:10px;border:1px solid var(--border-color,rgba(140,140,140,.35));border-radius:10px;background:var(--input-bg,transparent);color:inherit;font:inherit;box-sizing:border-box}
      .nexa-edit-controls{display:flex;gap:8px;justify-content:flex-end}
      .nexa-edit-controls button{border:1px solid var(--border-color,rgba(140,140,140,.28));background:transparent;color:inherit;border-radius:8px;padding:7px 12px;cursor:pointer}
      .nexa-edit-controls .nexa-edit-send{background:var(--accent-color,#555);color:white;border-color:transparent}
      .nexa-message-actions button:focus-visible,.nexa-edit-controls button:focus-visible{outline:2px solid var(--accent-color,#888);outline-offset:2px}
    `;
    document.head.appendChild(style);
}

function openMessageEditor(index, row) {
    if (busy || !Number.isInteger(index) || !conversation[index] || conversation[index].role !== "user") return;

    const existing = row.querySelector(".nexa-edit-box");
    if (existing) return;

    const editor = document.createElement("div");
    editor.className = "nexa-edit-box";

    const textarea = document.createElement("textarea");
    textarea.value = conversation[index].content;
    textarea.setAttribute("aria-label", "Edit your message");

    const controls = document.createElement("div");
    controls.className = "nexa-edit-controls";

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => editor.remove());

    const send = document.createElement("button");
    send.type = "button";
    send.className = "nexa-edit-send";
    send.textContent = "Save & resend";
    send.addEventListener("click", () => {
        const revised = textarea.value.trim();
        if (!revised) {
            alert("Your message cannot be empty.");
            return;
        }
        if (revised.length > 4000) {
            alert("Please keep your message under 4,000 characters.");
            return;
        }

        conversation = conversation.slice(0, index + 1);
        conversation[index] = { role: "user", content: revised };
        updateCurrentChat();
        renderMessages();
        generateResponse();
    });

    controls.append(cancel, send);
    editor.append(textarea, controls);
    row.appendChild(editor);
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

async function retryAssistantMessage(index) {
    if (busy || !Number.isInteger(index) || !conversation[index] || conversation[index].role !== "assistant") return;

    conversation = conversation.slice(0, index);
    updateCurrentChat();
    renderMessages();
    await generateResponse();
}

async function retryFailedMessage(userIndex) {
    if (busy || !Number.isInteger(userIndex) || !conversation[userIndex] || conversation[userIndex].role !== "user") return;

    conversation = conversation.slice(0, userIndex + 1);
    updateCurrentChat();
    renderMessages();
    await generateResponse();
}

async function reportMessage(index) {
    const message = conversation[index];
    if (!message || message.role !== "assistant") return;

    const reason = prompt(
        "Why are you reporting this NEXA response?\n\nExamples: inaccurate, unsafe, irrelevant, broken formatting, or other."
    );
    if (reason === null) return;

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
        alert("Please enter a short reason so the report is useful.");
        return;
    }

    const apiUrl = getApiUrl();
    if (!apiUrl) {
        alert("NEXA's backend URL is not configured.");
        return;
    }

    try {
        const response = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                action: "report",
                report: {
                    reason: trimmedReason.slice(0, 1000),
                    message: message.content.slice(0, 4000),
                    chatTitle: getCurrentChat()?.title || "Untitled chat",
                    messageIndex: index,
                    reportedAt: new Date().toISOString()
                }
            })
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
            throw new Error(data.error || `Report failed (${response.status}).`);
        }

        alert("Report sent. Thank you for the feedback!");
    } catch (error) {
        console.error("NEXA report error:", error);
        alert("NEXA couldn't send the report. Please try again later.");
    }
}

// --------------------------------
// STATUS ANIMATION
// --------------------------------

function getStatusMessages(message) {
    const text = message.toLowerCase();

    const weatherIntent =
        /\b(weather|forecast|temperature|snowfall|snow|rain|precipitation|wind chill|wind speed)\b/i.test(text);

    const researchIntent =
        /\b(search|research|look up|find sources|latest|current news|today's news|recent news|what happened today|browse|websites|sources)\b/i.test(text);

    if (weatherIntent) {
        return [
            "Checking the forecast...",
            "Looking at weather data...",
            "Analyzing conditions...",
            "Checking upcoming weather...",
            "Putting the forecast together..."
        ];
    }

    if (researchIntent) {
        return [
            "Searching sites...",
            "Looking for useful sources...",
            "Researching...",
            "Checking information...",
            "Comparing sources...",
            "Putting research together..."
        ];
    }

    return [
        "Thinking...",
        "Working on it...",
        "Putting things together...",
        "Preparing an answer...",
        "Almost there..."
    ];
}

function startStatusAnimation(message) {
    const status = document.createElement("div");

    status.className = "typing";
    status.textContent = "NEXA is thinking...";

    messagesContainer.appendChild(status);

    const messages = getStatusMessages(message);

    let index = 0;

    status.textContent = messages[index];

    const timer = setInterval(() => {
        index = (index + 1) % messages.length;

        status.textContent = messages[index];

        scrollToBottom();
    }, 1250);

    scrollToBottom();

    return {
        element: status,

        stop() {
            clearInterval(timer);
            status.remove();
        }
    };
}

// --------------------------------
// FAST TYPING ANIMATION
// --------------------------------

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function typeMessage(content, sources = [], messageIndex = -1) {
    const row = createMessageRow("assistant");
    const text = document.createElement("div");

    text.className = "message-content";
    const output = document.createElement("span");
    const cursor = document.createElement("span");

    cursor.className = "typing-cursor";
    cursor.textContent = "▋";

    text.append(output, cursor);
    row.appendChild(text);
    messagesContainer.appendChild(row);

    for (let i = 0; i < content.length; i += CHARACTERS_PER_STEP) {
        output.textContent += content.slice(i, i + CHARACTERS_PER_STEP);
        scrollToBottom();

        const chunk = content.slice(i, i + CHARACTERS_PER_STEP);
        let delay = TYPING_SPEED;
        if (/[.!?]/.test(chunk)) delay = 35;
        else if (/[,;:]/.test(chunk)) delay = 20;
        else if (chunk.includes("\n")) delay = 15;
        await sleep(delay);
    }

    text.innerHTML = "";
    renderMarkdown(content, text);
    addSources(text, sources);
    addMessageActions(row, "assistant", messageIndex);

    scrollToBottom();
    return row;
}

// --------------------------------
// API CONNECTION
// --------------------------------

function getApiUrl() {
    if (
        typeof NEXA_API_URL !== "string" ||
        !NEXA_API_URL.startsWith("https://")
    ) {
        return null;
    }

    return NEXA_API_URL;
}

async function sendMessage(message) {
    if (busy || !message.trim()) return;

    if (!getApiUrl()) {
        addMessage("assistant", "NEXA's backend URL is not configured. Please check config.js.");
        return;
    }

    if (!currentChatId) createChat();

    conversation.push({ role: "user", content: message.trim() });
    updateCurrentChat();
    renderMessages();

    input.value = "";
    input.style.height = "auto";

    await generateResponse();
}

async function generateResponse() {
    if (busy || conversation.length === 0) return;

    const lastMessage = conversation[conversation.length - 1];
    if (!lastMessage || lastMessage.role !== "user") return;

    const apiUrl = getApiUrl();
    if (!apiUrl) {
        addMessage("assistant", "NEXA's backend URL is not configured. Please check config.js.");
        return;
    }

    setBusy(true);
    const statusAnimation = startStatusAnimation(lastMessage.content);

    try {
        const response = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                messages: conversation.map(item => ({
                    role: item.role,
                    content: item.content
                }))
            })
        });

        let data;
        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (!response.ok) {
            const error = new Error(data.details || data.error || `Server error: ${response.status}`);
            error.retryable = data.retryable === true || response.status === 503 || response.status === 429;
            throw error;
        }

        if (typeof data.reply !== "string" || !data.reply.trim()) {
            throw new Error("The AI returned an empty response.");
        }

        const sources = Array.isArray(data.sources) ? data.sources : [];
        conversation.push({ role: "assistant", content: data.reply, sources });
        updateCurrentChat();

        statusAnimation.stop();
        await typeMessage(data.reply, sources, conversation.length - 1);

    } catch (error) {
        console.error("NEXA request error:", error);
        statusAnimation.stop();

        const message = error.retryable
            ? "NEXA couldn't reach the AI service after automatically retrying. You can try again below.\n\n" + (error.message || "Temporary service issue.")
            : "I couldn't complete that request.\n\n" + (error.message || "Please try again.");

        addMessage("assistant", message, [], conversation.length - 1, true);

    } finally {
        setBusy(false);
        if (input) input.focus();
    }
}

// --------------------------------
// BUSY STATE
// --------------------------------

function setBusy(value) {
    busy = value;

    if (!sendButton) return;

    sendButton.disabled = value;
    sendButton.textContent = value ? "…" : "↑";
}

// --------------------------------
// INPUT
// --------------------------------

if (form) {
    form.addEventListener("submit", event => {
        event.preventDefault();

        const message = input.value.trim();

        if (message) {
            sendMessage(message);
        }
    });
}

if (input) {
    input.addEventListener("input", () => {
        input.style.height = "auto";

        input.style.height =
            Math.min(input.scrollHeight, 150) + "px";
    });

    input.addEventListener("keydown", event => {
        if (
            event.key === "Enter" &&
            !event.shiftKey
        ) {
            event.preventDefault();

            form.requestSubmit();
        }
    });
}

// --------------------------------
// SUGGESTIONS
// --------------------------------

document.querySelectorAll(".suggestion").forEach(button => {
    button.addEventListener("click", () => {
        const prompt = button.dataset.prompt;

        if (prompt) {
            sendMessage(prompt);
        }
    });
});

// --------------------------------
// SIDEBAR
// --------------------------------

function closeMenu() {
    if (sidebar) sidebar.classList.remove("open");
    if (overlay) overlay.classList.remove("show");
}

if (menuButton) {
    menuButton.addEventListener("click", () => {
        sidebar.classList.add("open");
        overlay.classList.add("show");
    });
}

if (closeSidebar) {
    closeSidebar.addEventListener("click", closeMenu);
}

if (overlay) {
    overlay.addEventListener("click", closeMenu);
}

// --------------------------------
// NEW CHAT
// --------------------------------

if (newChatButton) {
    newChatButton.addEventListener("click", () => {
        if (busy) return;

        currentChatId = null;
        conversation = [];

        renderMessages();
        saveChats();

        input.value = "";
        input.style.height = "auto";
        input.focus();

        closeMenu();
    });
}

// --------------------------------
// STARTUP
// --------------------------------

function initialize() {
    injectMessageActionStyles();
    loadChats();

    renderHistory();

    let savedCurrentId = null;

    try {
        savedCurrentId = localStorage.getItem(
            CURRENT_CHAT_KEY
        );
    } catch (error) {
        console.error(
            "Could not read current chat:",
            error
        );
    }

    const savedChat = chats.find(
        chat => chat.id === savedCurrentId
    );

    if (savedChat) {
        currentChatId = savedChat.id;

        conversation = savedChat.messages
            .map(cleanStoredMessage)
            .filter(Boolean);

        renderMessages();
        renderHistory();

    } else {
        currentChatId = null;
        conversation = [];

        renderMessages();
    }
}

initialize();
