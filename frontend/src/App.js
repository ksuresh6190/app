import { useState, useEffect, useRef } from "react";
import "@/App.css";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Send, Bot, User } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [conversations, setConversations] = useState([]);
  const [currentConversation, setCurrentConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState("");
  const [selectedModel, setSelectedModel] = useState("openai");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async () => {
    try {
      const response = await axios.get(`${API}/conversations`);
      setConversations(response.data);
      
      // If no current conversation, create a new one
      if (!currentConversation && response.data.length === 0) {
        await createNewConversation();
      } else if (!currentConversation && response.data.length > 0) {
        setCurrentConversation(response.data[0]);
        loadMessages(response.data[0].id);
      }
    } catch (error) {
      console.error("Error loading conversations:", error);
      toast.error("Failed to load conversations");
    }
  };

  const createNewConversation = async () => {
    try {
      const response = await axios.post(`${API}/conversations`, {
        title: "New Chat"
      });
      const newConv = response.data;
      setConversations([newConv, ...conversations]);
      setCurrentConversation(newConv);
      setMessages([]);
      toast.success("New chat created");
    } catch (error) {
      console.error("Error creating conversation:", error);
      toast.error("Failed to create new chat");
    }
  };

  const deleteConversation = async (convId) => {
    try {
      await axios.delete(`${API}/conversations/${convId}`);
      const updatedConvs = conversations.filter(c => c.id !== convId);
      setConversations(updatedConvs);
      
      if (currentConversation?.id === convId) {
        if (updatedConvs.length > 0) {
          setCurrentConversation(updatedConvs[0]);
          loadMessages(updatedConvs[0].id);
        } else {
          await createNewConversation();
        }
      }
      
      toast.success("Chat deleted");
    } catch (error) {
      console.error("Error deleting conversation:", error);
      toast.error("Failed to delete chat");
    }
  };

  const loadMessages = async (conversationId) => {
    try {
      const response = await axios.get(`${API}/conversations/${conversationId}/messages`);
      setMessages(response.data);
    } catch (error) {
      console.error("Error loading messages:", error);
      toast.error("Failed to load messages");
    }
  };

  const selectConversation = (conv) => {
    setCurrentConversation(conv);
    loadMessages(conv.id);
  };

  const sendMessage = async () => {
    if (!inputMessage.trim() || !currentConversation) return;
    
    const userMsg = inputMessage;
    setInputMessage("");
    setIsLoading(true);
    
    try {
      const response = await axios.post(`${API}/chat`, {
        conversation_id: currentConversation.id,
        message: userMsg,
        model: selectedModel
      });
      
      setMessages([...messages, response.data.message, response.data.assistant_message]);
      
      // Reload conversations to update title if needed
      loadConversations();
    } catch (error) {
      console.error("Error sending message:", error);
      toast.error("Failed to send message");
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const getModelName = (provider) => {
    const names = {
      openai: "GPT-5.1",
      gemini: "Gemini 2.5 Flash",
      anthropic: "Claude Sonnet"
    };
    return names[provider] || provider;
  };

  return (
    <div className="App">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1 className="logo">Maffins AI</h1>
          <Button 
            data-testid="new-chat-button"
            onClick={createNewConversation} 
            className="new-chat-btn"
            size="sm"
          >
            <Plus className="w-4 h-4 mr-1" />
            New Chat
          </Button>
        </div>
        
        <ScrollArea className="conversations-list">
          {conversations.map((conv) => (
            <div
              key={conv.id}
              data-testid={`conversation-${conv.id}`}
              className={`conversation-item ${currentConversation?.id === conv.id ? 'active' : ''}`}
              onClick={() => selectConversation(conv)}
            >
              <span className="conversation-title">{conv.title}</span>
              <button
                data-testid={`delete-conversation-${conv.id}`}
                className="delete-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteConversation(conv.id);
                }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </ScrollArea>
      </aside>

      {/* Main Chat Area */}
      <main className="chat-main">
        {currentConversation ? (
          <>
            {/* Chat Header */}
            <div className="chat-header">
              <div className="model-selector">
                <label>Model:</label>
                <Select value={selectedModel} onValueChange={setSelectedModel}>
                  <SelectTrigger data-testid="model-selector" className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem data-testid="model-openai" value="openai">GPT-5.1</SelectItem>
                    <SelectItem data-testid="model-gemini" value="gemini">Gemini 2.5 Flash</SelectItem>
                    <SelectItem data-testid="model-anthropic" value="anthropic">Claude Sonnet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Messages Area */}
            <ScrollArea className="messages-area">
              {messages.length === 0 ? (
                <div className="empty-state">
                  <Bot className="empty-icon" />
                  <h2>Welcome to Maffins AI</h2>
                  <p>Your intelligent assistant combining the power of GPT, Gemini, and Claude</p>
                </div>
              ) : (
                <div className="messages-container">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      data-testid={`message-${msg.role}`}
                      className={`message ${msg.role}`}
                    >
                      <div className="message-icon">
                        {msg.role === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                      </div>
                      <div className="message-content">
                        <div className="message-text">{msg.content}</div>
                        {msg.role === 'assistant' && (
                          <div className="message-model">via {msg.model}</div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </ScrollArea>

            {/* Input Area */}
            <div className="input-area">
              <div className="input-container">
                <Input
                  data-testid="message-input"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Type your message..."
                  disabled={isLoading}
                  className="message-input"
                />
                <Button
                  data-testid="send-button"
                  onClick={sendMessage}
                  disabled={isLoading || !inputMessage.trim()}
                  className="send-btn"
                >
                  <Send className="w-5 h-5" />
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <Bot className="empty-icon" />
            <h2>No conversation selected</h2>
            <p>Create a new chat to get started</p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;