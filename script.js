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

    const body = document.createElement("div");
    body.className = "message-body";
    row.appendChild(body);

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
    const lines = String(content || "")
        .replace(/\r\n?/g, "\n")
        .split("\n");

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
// MESSAGE ACTION ICONS
// --------------------------------

function createActionIcon(name) {
    const icons = {
        edit: `
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 20h9"/>
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/>
            </svg>
        `,
        retry: `
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 7v5h-5"/>
                <path d="M4.93 19.07A9 9 0 0 0 19.07 4.93L20 7"/>
                <path d="M4 17v-5h5"/>
                <path d="M19.07 4.93A9 9 0 0 0 4.93 19.07L4 17"/>
            </svg>
        `,
        report: `
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 21V4"/>
                <path d="M5 4c5-4 9 4 14 0v11c-5 4-9-4-14 0"/>
            </svg>
        `
    };

    const wrapper = document.createElement("span");
    wrapper.innerHTML = icons[name];

    return wrapper.firstElementChild;
}

// --------------------------------
// MESSAGE ACTION STYLES
// --------------------------------

function injectMessageActionStyles() {
    if (document.getElementById("nexa-message-action-styles")) return;

    const style = document.createElement("style");

    style.id = "nexa-message-action-styles";

    style.textContent = `
        .message-body {
            display: flex;
            flex-direction: column;
            min-width: 0;
            max-width: min(85%, 760px);
        }

        .message.user .message-body {
            align-items: flex-end;
        }

        .message.assistant .message-body {
            align-items: flex-start;
        }

        .nexa-message-actions {
            display: flex;
            align-items: center;
            gap: 7px;
            margin-top: 7px;
            min-height: 25px;
            width: 100%;
        }

        .message.user .nexa-message-actions {
            justify-content: flex-end;
        }

        .message.assistant .nexa-message-actions {
            justify-content: flex-start;
        }

        .nexa-message-action {
            width: 27px;
            height: 27px;
            padding: 5px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: 0;
            border-radius: 7px;
            background: transparent;
            color: var(--muted, #9299a6);
            cursor: pointer;
            opacity: .72;
            transition:
                color .15s ease,
                background .15s ease,
                opacity .15s ease,
                transform .15s ease;
        }

        .nexa-message-action:hover {
            opacity: 1;
            background: rgba(130, 145, 170, .13);
            color: var(--text, #e8ebf1);
        }

        .nexa-message-action:focus-visible {
            outline: 2px solid #7298ff;
            outline-offset: 2px;
            opacity: 1;
        }

        .nexa-message-action svg {
            width: 16px;
            height: 16px;
            fill: none;
            stroke: currentColor;
            stroke-width: 1.8;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        .nexa-message-action.report:hover {
            color: #ff555d;
            background: rgba(255, 70, 80, .11);
        }

        .nexa-message-action.retry:hover {
            color: #8fb2ff;
        }

        .nexa-message-action.edit:hover {
            color: #8fb2ff;
        }

        .nexa-message-action:disabled {
            opacity: .35;
            cursor: not-allowed;
        }

        .nexa-message-action.retry.spinning svg {
            animation: nexaRetrySpin .65s linear infinite;
        }

        @keyframes nexaRetrySpin {
            to {
                transform: rotate(360deg);
            }
        }

        .nexa-edit-wrap {
            width: 100%;
            margin-top: 8px;
        }

        .nexa-edit-input {
            width: 100%;
            min-height: 76px;
            resize: vertical;
            padding: 10px 12px;
            border: 1px solid var(--border, #343a46);
            border-radius: 10px;
            background: var(--surface, #171a20);
            color: var(--text, #f1f3f7);
            font: inherit;
            line-height: 1.5;
            box-sizing: border-box;
        }

        .nexa-edit-controls {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            margin-top: 7px;
        }

        .nexa-edit-controls button {
            border: 1px solid var(--border, #343a46);
            border-radius: 7px;
            padding: 6px 11px;
            background: transparent;
            color: var(--text, #f1f3f7);
            font: inherit;
            font-size: 12px;
            cursor: pointer;
        }

        .nexa-edit-controls button.save {
            background: #315fbd;
            border-color: #315fbd;
            color: white;
        }

        .nexa-edit-controls button:disabled {
            opacity: .5;
            cursor: not-allowed;
        }
    `;

    document.head.appendChild(style);
}

// --------------------------------
// MESSAGE ACTION BUTTONS
// --------------------------------

function addMessageActions(row, role, messageIndex, failedUserIndex = null) {
    const actions = document.createElement("div");

    actions.className = "nexa-message-actions";

    if (role === "user") {
        const edit = document.createElement("button");

        edit.type = "button";
        edit.className = "nexa-message-action edit";
        edit.setAttribute("aria-label", "Edit message");
        edit.title = "Edit message";
        edit.appendChild(createActionIcon("edit"));

        edit.addEventListener("click", () => {
            openMessageEditor(messageIndex, row);
        });

        actions.appendChild(edit);

    } else {
        const retry = document.createElement("button");

        retry.type = "button";
        retry.className = "nexa-message-action retry";
        retry.setAttribute("aria-label", "Retry response");
        retry.title = "Retry response";
        retry.appendChild(createActionIcon("retry"));

        retry.addEventListener("click", () => {
            if (busy) return;

            retry.classList.add("spinning");

            if (failedUserIndex !== null) {
                retryFailedMessage(failedUserIndex);
            } else {
                retryAssistantMessage(messageIndex);
            }
        });

        actions.appendChild(retry);

        if (failedUserIndex === null) {
            const report = document.createElement("button");

            report.type = "button";
            report.className = "nexa-message-action report";
            report.setAttribute("aria-label", "Report response");
            report.title = "Report response";
            report.appendChild(createActionIcon("report"));

            report.addEventListener("click", () => {
                reportMessage(messageIndex);
            });

            actions.appendChild(report);
        }
    }

    const body = row.querySelector(".message-body") || row;

    body.appendChild(actions);
}

// --------------------------------
// ADD MESSAGE
// --------------------------------

function addMessage(
    role,
    content,
    sources = [],
    messageIndex = -1,
    failedUserIndex = null
) {
    const row = createMessageRow(role);

    const text = document.createElement("div");
    text.className = "message-content";

    renderMarkdown(content, text);

    const body = row.querySelector(".message-body") || row;

    body.appendChild(text);

    if (role === "assistant") {
        addSources(text, sources);
    }

    addMessageActions(row, role, messageIndex, failedUserIndex);

    messagesContainer.appendChild(row);

    scrollToBottom();

    return row;
}

// --------------------------------
// RENDER MESSAGES
// --------------------------------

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
// EDIT MESSAGE
// --------------------------------

function openMessageEditor(index, row) {
    if (
        busy ||
        !conversation[index] ||
        conversation[index].role !== "user"
    ) {
        return;
    }

    const existing = row.querySelector(".nexa-edit-wrap");

    if (existing) return;

    const wrap = document.createElement("div");
    wrap.className = "nexa-edit-wrap";

    const textarea = document.createElement("textarea");

    textarea.className = "nexa-edit-input";
    textarea.maxLength = 4000;
    textarea.value = conversation[index].content;

    const controls = document.createElement("div");
    controls.className = "nexa-edit-controls";

    const cancel = document.createElement("button");

    cancel.type = "button";
    cancel.textContent = "Cancel";

    cancel.addEventListener("click", () => {
        wrap.remove();
    });

    const save = document.createElement("button");

    save.type = "button";
    save.className = "save";
    save.textContent = "Save & resend";

    save.addEventListener("click", async () => {
        const updated = textarea.value.trim();

        if (!updated) {
            textarea.focus();
            return;
        }

        if (busy) return;

        conversation = conversation.slice(0, index + 1);

        conversation[index] = {
            role: "user",
            content: updated
        };

        updateCurrentChat();
        renderMessages();

        await requestAssistantResponse(updated);
    });

    controls.append(cancel, save);

    wrap.append(textarea, controls);

    (row.querySelector(".message-body") || row).appendChild(wrap);

    textarea.focus();

    textarea.setSelectionRange(
        textarea.value.length,
        textarea.value.length
    );

    scrollToBottom();
}

// --------------------------------
// RETRY RESPONSE
// --------------------------------

async function retryAssistantMessage(index) {
    if (
        busy ||
        !conversation[index] ||
        conversation[index].role !== "assistant"
    ) {
        return;
    }

    conversation = conversation.slice(0, index);

    updateCurrentChat();
    renderMessages();

    const lastUser = [...conversation]
        .reverse()
        .find(message => message.role === "user");

    if (lastUser) {
        await requestAssistantResponse(lastUser.content);
    }
}

async function retryFailedMessage(userIndex) {
    if (
        busy ||
        !conversation[userIndex] ||
        conversation[userIndex].role !== "user"
    ) {
        return;
    }

    conversation = conversation.slice(0, userIndex + 1);

    updateCurrentChat();
    renderMessages();

    await requestAssistantResponse(conversation[userIndex].content);
}

// --------------------------------
// REPORT RESPONSE
// --------------------------------

async function reportMessage(index) {
    const message = conversation[index];

    if (!message || message.role !== "assistant") return;

    const reason = window.prompt(
        "Why are you reporting this response?"
    );

    if (!reason || !reason.trim()) return;

    const apiUrl = getApiUrl();

    if (!apiUrl) {
        window.alert("NEXA backend is not configured.");
        return;
    }

    try {
        const response = await fetch(apiUrl, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                action: "report",

                report: {
                    reason: reason.trim(),
                    message: message.content,
                    chatTitle: getCurrentChat()?.title || "New chat",
                    messageIndex: index,
                    reportedAt: new Date().toISOString()
                }
            })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.success) {
            throw new Error(
                data.error ||
                data.details ||
                "Report could not be submitted."
            );
        }

        window.alert("Thanks. Your report was submitted.");

    } catch (error) {
        console.error("NEXA report error:", error);

        window.alert(
            "Could not submit the report. Please try again later."
        );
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

    (row.querySelector(".message-body") || row).appendChild(text);

    messagesContainer.appendChild(row);

    for (
        let i = 0;
        i < content.length;
        i += CHARACTERS_PER_STEP
    ) {
        output.textContent += content.slice(
            i,
            i + CHARACTERS_PER_STEP
        );

        scrollToBottom();

        const chunk = content.slice(
            i,
            i + CHARACTERS_PER_STEP
        );

        let delay = TYPING_SPEED;

        if (/[.!?]/.test(chunk)) {
            delay = 35;
        } else if (/[,;:]/.test(chunk)) {
            delay = 20;
        } else if (chunk.includes("\n")) {
            delay = 15;
        }

        await sleep(delay);
    }

    text.innerHTML = "";

    renderMarkdown(content, text);
    addSources(text, sources);

    addMessageActions(
        row,
        "assistant",
        messageIndex
    );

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

// --------------------------------
// SEND MESSAGE
// --------------------------------

async function sendMessage(message) {
    if (busy || !message.trim()) return;

    const apiUrl = getApiUrl();

    if (!apiUrl) {
        addMessage(
            "assistant",
            "NEXA's backend URL is not configured. Please check config.js."
        );

        return;
    }

    if (!currentChatId) {
        createChat();
    }

    welcome.style.display = "none";

    conversation.push({
        role: "user",
        content: message
    });

    updateCurrentChat();
    renderMessages();

    input.value = "";
    input.style.height = "auto";

    await requestAssistantResponse(message);
}

// --------------------------------
// REQUEST ASSISTANT RESPONSE
// --------------------------------

async function requestAssistantResponse(statusPrompt) {
    if (busy) return;

    const apiUrl = getApiUrl();

    if (!apiUrl) return;

    setBusy(true);

    const statusAnimation = startStatusAnimation(
        statusPrompt || ""
    );

    try {
        const response = await fetch(apiUrl, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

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
            throw new Error(
                "The server returned an invalid response."
            );
        }

        if (!response.ok) {
            const error = new Error(
                data.details ||
                data.error ||
                `Server error: ${response.status}`
            );

            error.retryable =
                data.retryable === true ||
                response.status >= 500 ||
                response.status === 429;

            throw error;
        }

        if (
            typeof data.reply !== "string" ||
            !data.reply.trim()
        ) {
            throw new Error(
                "The AI returned an empty response."
            );
        }

        const sources = Array.isArray(data.sources)
            ? data.sources
            : [];

        conversation.push({
            role: "assistant",
            content: data.reply,
            sources
        });

        updateCurrentChat();

        statusAnimation.stop();

        await typeMessage(
            data.reply,
            sources,
            conversation.length - 1
        );

    } catch (error) {
        console.error("NEXA request error:", error);

        statusAnimation.stop();

        const userIndex = conversation.length - 1;

        addMessage(
            "assistant",
            "I couldn't complete that request.\n\n" +
            (error.message || "Please try again."),
            [],
            -1,
            userIndex
        );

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
