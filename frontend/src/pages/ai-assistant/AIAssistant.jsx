
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import API_BASE_URL from "../../services/api";
import "./AIAssistant.css";

function AIAssistant({ onClose }) {
  const [conversations, setConversations] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [isHistoryOpen, setIsHistoryOpen] = useState(true);
  const [isRecentChatsOpen, setIsRecentChatsOpen] = useState(true);

  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState("");

  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  // Rename and Delete states
  const [openMenuChatId, setOpenMenuChatId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({
  top: 0,
  left: 0,
});
  const menuRef = useRef(null);
  const menuTriggerRef = useRef(null);
  const [editingChatId, setEditingChatId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [actionError, setActionError] = useState("");

  const [deleteTargetChat, setDeleteTargetChat] = useState(null);
  const [visibleChatCount, setVisibleChatCount] = useState(10);


  // Get authentication token
  const getToken = () => {
    return sessionStorage.getItem("access_token");
  };

  // Safely read API response
  const readResponse = async (response) => {
    const text = await response.text();

    if (!text) {
      return {};
    }

    try {
      return JSON.parse(text);
    } catch {
      return {};
    }
  };


useEffect(() => {
  function handleOutsideClick(event) {
    const clickedInsideMenu =
      menuRef.current?.contains(event.target);

    const clickedTrigger =
      menuTriggerRef.current?.contains(event.target);

    if (!clickedInsideMenu && !clickedTrigger) {
      setOpenMenuChatId(null);
    }
  }

  document.addEventListener("mousedown", handleOutsideClick);

  return () => {
    document.removeEventListener("mousedown", handleOutsideClick);
  };
}, []);

  // Load chat history
  useEffect(() => {
    async function loadConversations() {
      const token = getToken();

      if (!token) return;

      try {
        setHistoryLoading(true);
        setHistoryError("");

        const response = await fetch(
          `${API_BASE_URL}/ai-assistant/conversations/?limit=15&offset=0`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await readResponse(response);

        if (!response.ok) {
          throw new Error(
            data.detail || "Could not load chat history."
          );
        }

        setConversations(Array.isArray(data) ? data : []);
      } catch (error) {
        setHistoryError(error.message);
      } finally {
        setHistoryLoading(false);
      }
    }

    loadConversations();
  }, []);

  // Create new chat
  async function handleNewChat() {
    const token = getToken();

    if (!token) {
      setHistoryError("Please login again.");
      return;
    }

    try {
      setHistoryError("");
      setMessagesError("");
      setSendError("");
      setActionError("");
      setOpenMenuChatId(null);
      setEditingChatId(null);

      const response = await fetch(
        `${API_BASE_URL}/ai-assistant/conversations/`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: "New Chat",
          }),
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not create new chat."
        );
      }

      setConversations((previous) => [data, ...previous]);

      // Automatically open the new chat
      setActiveChatId(data.id);
      setMessages([]);
      setQuestion("");
    } catch (error) {
      setHistoryError(error.message);
    }
  }

  // Select existing chat
  async function handleSelectChat(chatId) {
    const token = getToken();

    if (!token) {
      setMessagesError("Please login again.");
      return;
    }

    try {
      setActiveChatId(chatId);
      setMessagesLoading(true);
      setMessagesError("");
      setSendError("");
      setMessages([]);
      setQuestion("");

      const response = await fetch(
        `${API_BASE_URL}/ai-assistant/conversations/${chatId}/messages`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not load messages."
        );
      }

      setMessages(Array.isArray(data) ? data : []);
    } catch (error) {
      setMessagesError(error.message);
    } finally {
      setMessagesLoading(false);
    }
  }

  // Send message to AI
  async function handleSendMessage(event) {
    event.preventDefault();

    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || !activeChatId || sending) {
      return;
    }

    const token = getToken();

    if (!token) {
      setSendError("Please login again.");
      return;
    }

    try {
      setSending(true);
      setSendError("");
      setMessagesError("");

      // Step 1: Save user message
      const saveResponse = await fetch(
        `${API_BASE_URL}/ai-assistant/conversations/${activeChatId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role: "user",
            content: trimmedQuestion,
          }),
        }
      );

      const savedMessage = await readResponse(saveResponse);

      if (!saveResponse.ok) {
        throw new Error(
          savedMessage.detail || "Could not save your message."
        );
      }

      setMessages((previous) => [...previous, savedMessage]);
      setQuestion("");

      // Step 2: Ask AI
      const askResponse = await fetch(
        `${API_BASE_URL}/ai-assistant/ask`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: trimmedQuestion,
            limit: 5,
            conversation_id: activeChatId,
          }),
        }
      );

      const askData = await readResponse(askResponse);

      if (!askResponse.ok) {
        throw new Error(
          askData.detail || "AI could not generate an answer."
        );
      }

      // Step 3: Reload messages including AI response
      const historyResponse = await fetch(
        `${API_BASE_URL}/ai-assistant/conversations/${activeChatId}/messages`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const historyData = await readResponse(historyResponse);

      if (!historyResponse.ok) {
        throw new Error(
          "Could not reload conversation messages."
        );
      }

      setMessages(
        Array.isArray(historyData) ? historyData : []
      );

      // Refresh chat history order
      setConversations((previous) =>
        previous.map((chat) =>
          chat.id === activeChatId
            ? {
                ...chat,
                updated_at: new Date().toISOString(),
              }
            : chat
        )
      );
    } catch (error) {
      setSendError(error.message);
    } finally {
      setSending(false);
    }
  }

  // Rename chat
  const handleRenameChat = async (chatId) => {
    const newTitle = editingTitle.trim();

    if (!newTitle) {
      setActionError("Chat title cannot be empty.");
      return;
    }

    const token = getToken();

    if (!token) {
      setActionError("Please login again.");
      return;
    }

    try {
      setActionError("");

      const response = await fetch(
        `${API_BASE_URL}/ai-assistant/conversations/${chatId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: newTitle,
          }),
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not rename chat."
        );
      }

      setConversations((previous) =>
        previous.map((chat) =>
          chat.id === chatId
            ? {
                ...chat,
                title: data.title || newTitle,
              }
            : chat
        )
      );

      setEditingChatId(null);
      setEditingTitle("");
      setOpenMenuChatId(null);
    } catch (error) {
      setActionError(error.message);
    }
  };


  // Pin or Unpin chat
  const handleTogglePin = async (chatId) => {
    const token = getToken();

    if (!token) {
      setActionError("Please login again.");
      return;
    }

    try {
      setActionError("");

      const response = await fetch(
        `${API_BASE_URL}/ai-assistant/conversations/${chatId}/pin`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not update pin status."
        );
      }

      setConversations((previous) =>
        previous
          .map((chat) =>
            chat.id === chatId
              ? {
                  ...chat,
                  is_pinned: data.is_pinned,
                }
              : chat
          )
          .sort((a, b) => {
            if (a.is_pinned !== b.is_pinned) {
              return Number(b.is_pinned) - Number(a.is_pinned);
            }

            return (
              new Date(b.updated_at) - new Date(a.updated_at)
            );
          })
      );

      setOpenMenuChatId(null);
    } catch (error) {
      setActionError(error.message);
    }
  };

  // Delete chat
  const handleDeleteChat = async (chatId) => {

    const token = getToken();

    if (!token) {
      setActionError("Please login again.");
      return;
    }

    try {
      setActionError("");

      const response = await fetch(
        `${API_BASE_URL}/ai-assistant/conversations/${chatId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not delete chat."
        );
      }

      // Remove deleted chat from history
      setConversations((previous) =>
      previous.filter(
        (chat) => String(chat.id) !== String(chatId)
      )
    );

      // Reset conversation area if active chat is deleted
      if (String(activeChatId) === String(chatId)) {
        setActiveChatId(null);
        setMessages([]);
        setQuestion("");
        setMessagesError("");
        setSendError("");
      }

      setDeleteTargetChat(null);
    setOpenMenuChatId(null);
    setActionError("");
  } catch (error) {
    setActionError(error.message);
  }
};
  return (
    <section className="ai-assistant-main">

      {/* CHAT HISTORY SIDEBAR */}
      <aside
        className={`ai-chat-history ${
          isHistoryOpen ? "expanded" : "collapsed"
        }`}
      >
        {isHistoryOpen ? (
          <>
            <div className="ai-history-header">
              <h3>Chat History</h3>

              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
               data-tooltip="Collapse Sidebar"
               aria-label="Collapse Sidebar"
              >
                <span className="ai-sidebar-link-icon">◧</span>
              </button>
            </div>

            {/* NEW CHAT BUTTON */}
            <button
              type="button"
              className="ai-new-chat-button"
              onClick={handleNewChat}
            >
              <span className="ai-sidebar-link-icon">✎</span>
              <span>New Chat</span>
            </button>

            {/* RECENT CHATS HEADER */}
            <div className="ai-recent-header">
              <h4>Recent Chats</h4>

              <button
                type="button"
                onClick={() =>
                  setIsRecentChatsOpen((previous) => !previous)
                }
                 data-tooltip={
  isRecentChatsOpen
    ? "Collapse Recent Chats"
    : "Expand Recent Chats"
}
aria-label={
  isRecentChatsOpen
    ? "Collapse Recent Chats"
    : "Expand Recent Chats"
}
              >
                <span className="ai-recent-toggle-icon">
                   {isRecentChatsOpen ? "⌄" : "›"}
                </span>
               </button>
              </div>

            {/* CHAT LIST */}
            {isRecentChatsOpen && (
              <div className="ai-chat-list">

                {/* RENAME / DELETE ERROR */}
                {actionError && (
                  <p className="ai-history-error">
                    {actionError}
                  </p>
                )}

                {historyLoading ? (
                  <p>Loading conversations...</p>
                ) : historyError ? (
                  <p>{historyError}</p>
                ) : conversations.length === 0 ? (
                  <p>No conversations yet</p>
                ) : (
                 conversations.slice(0, visibleChatCount).map((chat) => (
                    
<div className="ai-chat-item-wrapper" key={chat.id}
ref={openMenuChatId === chat.id ? menuRef : null}
>
  {editingChatId === chat.id ? (
    <form
      className="ai-chat-rename-inline"
      onSubmit={(event) => {
        event.preventDefault();
        handleRenameChat(chat.id);
      }}
    >
      <input
        type="text"
        value={editingTitle}
        onChange={(event) => setEditingTitle(event.target.value)}
        autoFocus
        maxLength={150}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setEditingChatId(null);
            setEditingTitle("");
            setActionError("");
          }
        }}
      />

      <button type="submit" title="Save" aria-label="Save">
        ✓
      </button>

      <button
        type="button"
        title="Cancel"
        aria-label="Cancel"
        onClick={() => {
          setEditingChatId(null);
          setEditingTitle("");
          setActionError("");
        }}
      >
        ×
      </button>
    </form>
  ) : (
    <>
      <button
        type="button"
        className={`ai-chat-item ${
          String(activeChatId) === String(chat.id) ? "active" : ""
        }`}
        onClick={() => {
          setOpenMenuChatId(null);
          handleSelectChat(chat.id);
        }}
      >
        <span className="ai-chat-title">
           {chat.title || "New Chat"}
        </span>

      {chat.is_pinned && (
         <span className="ai-chat-pinned-icon" title="Pinned">
            📌
           </span>
          )}
      </button>
        <button
  type="button"
  className="ai-chat-menu-trigger"
  aria-label="Chat options"
  ref={openMenuChatId === chat.id ? menuTriggerRef : null}
  
onClick={(event) => {
  if (openMenuChatId === chat.id) {
    setOpenMenuChatId(null);
    return;
  }

  const rect = event.currentTarget.getBoundingClientRect();

  const menuWidth = 160;
  const menuHeight = 130;
  const gap = 5;

  let top = rect.bottom + gap;


  if (top + menuHeight > window.innerHeight - 10) {
    top = rect.top - menuHeight - gap;
  }


  let left = rect.right - menuWidth;

  left = Math.max(10, Math.min(
    left,
    window.innerWidth - menuWidth - 10
  ));

  setMenuPosition({ top, left });
  setOpenMenuChatId(chat.id);
}}

>
  ⋯
</button>
     

      {openMenuChatId === chat.id &&
  createPortal(
    <div
      className="ai-chat-menu"
      ref={menuRef}
      style={{
        position: "fixed",
        top: `${menuPosition.top}px`,
        left: `${menuPosition.left}px`,
        width: "160px",
        zIndex: 99999,
      }}
    >
      <button
        type="button"
        onClick={() => {
          setEditingChatId(chat.id);
          setEditingTitle(chat.title || "");
          setOpenMenuChatId(null);
          setActionError("");
        }}
      >
        <span>✎</span>
        Rename
      </button>

      <button
        type="button"
        onClick={() => handleTogglePin(chat.id)}
      >
        <span>{chat.is_pinned ? "📌" : "📍"}</span>
        {chat.is_pinned ? "Unpin" : "Pin"}
      </button>

      <button
        type="button"
        className="delete-option"
        onClick={() => {
          setDeleteTargetChat(chat);
          setOpenMenuChatId(null);
          setActionError("");
        }}
      >
        <span>⌫</span>
        Delete
      </button>
    </div>,
    document.body
  )}
    </>
  )}
</div>

                  ))
                )}
              {visibleChatCount < conversations.length && (
  <button
    type="button"
    className="ai-show-more-button"
    onClick={() =>
      setVisibleChatCount((previous) => previous + 4)
    }
  >
    Show more
    <span>↓</span>
  </button>
)}

              </div>

            )}
          </>
        ) : (

          /* COLLAPSED SIDEBAR */
          <div className="ai-sidebar-icon-rail">

             {/* Expand Sidebar */}
            <button
              type="button"
              className="ai-sidebar-icon-button"
              onClick={() => setIsHistoryOpen(true)}
             data-tooltip="Expand Sidebar"
             aria-label="Expand Sidebar"
            >
                  <span>◧</span>
            </button>

           {/* New Chat */}
            <button
              type="button"
              className="ai-sidebar-icon-button"
              onClick={handleNewChat}
              title="New Chat"
              aria-label="New Chat"
            >
              <span>＋</span>
            </button>

            {/* Chat History */}
            <button
              type="button"
              className="ai-sidebar-icon-button"
              onClick={() => setIsHistoryOpen(true)}
              title="Chat History"
              aria-label="Chat History"
            >
              <span>◷</span>
            </button>

          </div>
        )}
      </aside>

      {/* CONVERSATION AREA */}
      <div className="ai-conversation-area">

        {/* TOPBAR */}
        <div className="ai-assistant-topbar">
          <div className="ai-assistant-topbar-title">
            <h2>
              {activeChatId
                ? conversations.find(
                    (chat) =>
                      String(chat.id) === String(activeChatId)
                  )?.title || "New Chat"
                : "New Conversation"}
            </h2>
          </div>

          <button
            type="button"
            className="ai-assistant-close"
            onClick={onClose}
            aria-label="Close AI Assistant"
            title="Back to Dashboard"
          >
            ×
          </button>
        </div>

        {/* MESSAGES */}
        <div className="ai-conversation-content">

          {messagesLoading ? (
            <p>Loading messages...</p>
          ) : messagesError ? (
            <p>{messagesError}</p>
          ) : activeChatId ? (
            <div className="ai-message-list">

              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`ai-message ${message.role}`}
                >
                  <p>{message.content}</p>
                </div>
              ))}

              {sending && (
                <div className="ai-message assistant">
                  <p>AI is thinking...</p>
                </div>
              )}

            </div>
          ) : (
            <div className="ai-assistant-welcome">
              <h2>How can I help you today?</h2>

              <p>
                Ask questions and explore information from your
                company documents.
              </p>
            </div>
          )}

        </div>

        {/* SEND ERROR */}
        {sendError && (
          <p className="ai-send-error">
            {sendError}
          </p>
        )}

        {/* MESSAGE INPUT BOX */}
        <form
          className="ai-message-form"
          onSubmit={handleSendMessage}
        >
          <input
            type="text"
            className="ai-message-input"
            placeholder={
              activeChatId
                ? "Ask anything about your company documents..."
                : "Create or select a chat first..."
            }
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            disabled={!activeChatId || sending}
          />

          <button
            type="submit"
            className="ai-send-button"
            disabled={
              !activeChatId ||
              !question.trim() ||
              sending
            }
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </form>
        

{deleteTargetChat && (
  <div
    className="ai-modal-overlay"
    onClick={() => {
      setDeleteTargetChat(null);
      setActionError("");
    }}
  >
    <div
      className="ai-action-modal"
      onClick={(event) => event.stopPropagation()}
    >
      <h3>Delete chat?</h3>

      <p>
        Are you sure you want to delete{" "}
        <strong>
          {deleteTargetChat.title || "New Chat"}
        </strong>
        ? This action cannot be undone.
      </p>

      {actionError && (
        <p className="ai-modal-error">{actionError}</p>
      )}

      <div className="ai-modal-actions">
        <button
          type="button"
          className="ai-modal-cancel"
          onClick={() => {
            setDeleteTargetChat(null);
            setActionError("");
          }}
        >
          Cancel
        </button>

        <button
          type="button"
          className="ai-modal-delete"
          onClick={() => handleDeleteChat(deleteTargetChat.id)}
        >
          Delete
        </button>
      </div>
    </div>
  </div>
)}
  </div>
 
    </section>
  );
}

export default AIAssistant;
