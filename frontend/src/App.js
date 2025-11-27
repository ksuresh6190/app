import { useState, useEffect, useRef } from "react";
import "@/App.css";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Trash2, Plus, Send, Bot, User, Menu, X, Sparkles } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const SUGGESTION_QUESTIONS = [
  "Explain quantum computing in simple terms",
  "Write a Python function to sort a list",
  "What are the benefits of meditation?",
  "Create a workout plan for beginners"
];

function App() {
  const [conversations, setConversations] = useState([]);
  const [currentConversation, setCurrentConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState("");
  const [availableModels, setAvailableModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState("gpt-5.1");
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const [authMode, setAuthMode] = useState("login"); // "login" or "register"
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userName, setUserName] = useState("");
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    loadModels();
    loadConversations();
  }, []);

  const loadModels = async () => {
    try {
      const response = await axios.get(`${API}/models`);
      setAvailableModels(response.data);
    } catch (error) {
      console.error("Error loading models:", error);
    }
  };

  const loadConversations = async () => {
    try {
      const response = await axios.get(`${API}/conversations`);
      setConversations(response.data);
      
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
      setSidebarOpen(false);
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
    setSidebarOpen(false);
  };

  const sendMessage = async (messageText = null) => {
    const msgToSend = messageText || inputMessage;
    if (!msgToSend.trim() || !currentConversation) return;
    
    setInputMessage("");
    setIsLoading(true);
    
    try {
      const response = await axios.post(`${API}/chat`, {
        conversation_id: currentConversation.id,
        message: msgToSend,
        model: selectedModel
      });
      
      setMessages([...messages, response.data.message, response.data.assistant_message]);
      loadConversations();
    } catch (error) {
      console.error("Error sending message:", error);
      toast.error("Failed to send message");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestionClick = (question) => {
    sendMessage(question);
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleAuth = (mode) => {
    setAuthMode(mode);
    setShowAuthDialog(true);
  };

  const handleAuthSubmit = (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const name = formData.get('name');
    
    setUserName(name || 'Guest');
    setIsAuthenticated(true);
    setShowAuthDialog(false);
    toast.success(`Welcome ${name || 'Guest'}!`);
  };

  const handleSkipAuth = () => {
    setUserName('Guest');
    setIsAuthenticated(true);
    setShowAuthDialog(false);
    toast.success('Continue as Guest');
  };

  const getModelDisplayName = (modelKey) => {
    const model = availableModels.find(m => m.key === modelKey);
    return model ? model.name : modelKey;
  };

  return (
    <div className="App">
      {/* Mobile Menu Button */}
      <button 
        className="mobile-menu-btn"
        onClick={() => setSidebarOpen(!sidebarOpen)}
        data-testid="mobile-menu-button"
      >
        {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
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

        {/* Auth Section */}
        <div className="sidebar-footer">
          {isAuthenticated ? (
            <div className="user-info">
              <User className="w-5 h-5" />
              <span>{userName}</span>
            </div>
          ) : (
            <div className="auth-buttons">
              <Button 
                data-testid="login-button"
                onClick={() => handleAuth('login')} 
                variant="outline" 
                size="sm"
                className="auth-btn"
              >
                Login
              </Button>
              <Button 
                data-testid="register-button"
                onClick={() => handleAuth('register')} 
                size="sm"
                className="auth-btn"
              >
                Register
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div 
          className="sidebar-overlay" 
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Chat Area */}
      <main className="chat-main">
        {currentConversation ? (
          <>
            {/* Chat Header */}
            <div className="chat-header">
              <div className="model-selector">
                <label>Model:</label>
                <Select value={selectedModel} onValueChange={setSelectedModel}>
                  <SelectTrigger data-testid="model-selector" className="model-select-trigger">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableModels.map((model) => (
                      <SelectItem 
                        key={model.key} 
                        value={model.key}
                        data-testid={`model-${model.key}`}
                      >
                        {model.name}
                      </SelectItem>
                    ))}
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
                  <p>Your intelligent assistant combining the power of multiple AI models</p>
                  
                  {/* Suggestion Questions */}
                  <div className="suggestions-grid">
                    {SUGGESTION_QUESTIONS.map((question, index) => (
                      <button
                        key={index}
                        data-testid={`suggestion-${index}`}
                        className="suggestion-card"
                        onClick={() => handleSuggestionClick(question)}
                      >
                        <Sparkles className="suggestion-icon" />
                        <span>{question}</span>
                      </button>
                    ))}
                  </div>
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
                        <div className="message-text">
                          {msg.role === 'assistant' ? (
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {msg.content}
                            </ReactMarkdown>
                          ) : (
                            msg.content
                          )}
                        </div>
                        {msg.role === 'assistant' && (
                          <div className="message-model">via {getModelDisplayName(msg.model)}</div>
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
                  onClick={() => sendMessage()}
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

      {/* Auth Dialog */}
      <Dialog open={showAuthDialog} onOpenChange={setShowAuthDialog}>
        <DialogContent className="auth-dialog" data-testid="auth-dialog">
          <DialogHeader>
            <DialogTitle>{authMode === 'login' ? 'Login' : 'Register'}</DialogTitle>
            <DialogDescription>
              {authMode === 'login' 
                ? 'Login to save your conversations across devices' 
                : 'Create an account to get started'}
            </DialogDescription>
          </DialogHeader>
          
          <form onSubmit={handleAuthSubmit} className="auth-form">
            <div className="form-group">
              <label htmlFor="name">Name</label>
              <Input 
                id="name" 
                name="name" 
                placeholder="Enter your name" 
                data-testid="auth-name-input"
              />
            </div>
            
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <Input 
                id="email" 
                name="email" 
                type="email" 
                placeholder="Enter your email" 
                data-testid="auth-email-input"
              />
            </div>
            
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <Input 
                id="password" 
                name="password" 
                type="password" 
                placeholder="Enter your password" 
                data-testid="auth-password-input"
              />
            </div>
            
            <div className="auth-actions">
              <Button type="submit" className="w-full" data-testid="auth-submit-button">
                {authMode === 'login' ? 'Login' : 'Register'}
              </Button>
              
              <Button 
                type="button" 
                variant="ghost" 
                className="w-full" 
                onClick={handleSkipAuth}
                data-testid="skip-auth-button"
              >
                Continue as Guest
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default App;