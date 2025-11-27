from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Get Emergent LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

# Model mappings
MODEL_CONFIG = {
    "gpt-5.1": {"provider": "openai", "model": "gpt-5.1", "display_name": "GPT-5.1"},
    "gpt-5": {"provider": "openai", "model": "gpt-5", "display_name": "GPT-5"},
    "gpt-4o": {"provider": "openai", "model": "gpt-4o", "display_name": "GPT-4o"},
    "o3": {"provider": "openai", "model": "o3", "display_name": "O3"},
    "o1": {"provider": "openai", "model": "o1", "display_name": "O1"},
    "gemini-2.5-flash": {"provider": "gemini", "model": "gemini-2.5-flash", "display_name": "Gemini 2.5 Flash"},
    "gemini-2.5-pro": {"provider": "gemini", "model": "gemini-2.5-pro", "display_name": "Gemini 2.5 Pro"},
    "gemini-2.0-flash": {"provider": "gemini", "model": "gemini-2.0-flash", "display_name": "Gemini 2.0 Flash"},
    "claude-4-sonnet": {"provider": "anthropic", "model": "claude-4-sonnet-20250514", "display_name": "Claude 4 Sonnet"},
    "claude-4-opus": {"provider": "anthropic", "model": "claude-4-opus-20250514", "display_name": "Claude 4 Opus"},
    "claude-3.5-haiku": {"provider": "anthropic", "model": "claude-3-5-haiku-20241022", "display_name": "Claude 3.5 Haiku"},
}

# Define Models
class Conversation(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str = "New Chat"
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class Message(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    conversation_id: str
    role: str  # "user" or "assistant"
    content: str
    model: str
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class ConversationCreate(BaseModel):
    title: Optional[str] = "New Chat"

class ChatRequest(BaseModel):
    conversation_id: str
    message: str
    model: str  # model key from MODEL_CONFIG

class ChatResponse(BaseModel):
    message: Message
    assistant_message: Message

# Routes
@api_router.get("/")
async def root():
    return {"message": "Maffins AI API"}

# Get available models
@api_router.get("/models")
async def get_models():
    return [
        {"key": key, "name": config["display_name"], "provider": config["provider"]}
        for key, config in MODEL_CONFIG.items()
    ]

# Conversation endpoints
@api_router.post("/conversations", response_model=Conversation)
async def create_conversation(input: ConversationCreate):
    conversation = Conversation(title=input.title if input.title else "New Chat")
    doc = conversation.model_dump()
    await db.conversations.insert_one(doc)
    return conversation

@api_router.get("/conversations", response_model=List[Conversation])
async def get_conversations():
    conversations = await db.conversations.find({}, {"_id": 0}).sort("updated_at", -1).to_list(1000)
    return conversations

@api_router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str):
    # Delete conversation
    result = await db.conversations.delete_one({"id": conversation_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    # Delete all messages in the conversation
    await db.messages.delete_many({"conversation_id": conversation_id})
    
    return {"message": "Conversation deleted successfully"}

# Message endpoints
@api_router.get("/conversations/{conversation_id}/messages", response_model=List[Message])
async def get_messages(conversation_id: str):
    messages = await db.messages.find(
        {"conversation_id": conversation_id}, 
        {"_id": 0}
    ).sort("timestamp", 1).to_list(1000)
    return messages

# Chat endpoint
@api_router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    try:
        # Verify conversation exists
        conversation = await db.conversations.find_one({"id": request.conversation_id}, {"_id": 0})
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
        
        # Get model configuration
        if request.model not in MODEL_CONFIG:
            raise HTTPException(status_code=400, detail="Invalid model selected")
        
        model_config = MODEL_CONFIG[request.model]
        provider = model_config["provider"]
        model_name = model_config["model"]
        
        # Get conversation history for context
        history = await db.messages.find(
            {"conversation_id": request.conversation_id},
            {"_id": 0}
        ).sort("timestamp", 1).to_list(100)
        
        # Create user message
        user_message = Message(
            conversation_id=request.conversation_id,
            role="user",
            content=request.message,
            model=request.model
        )
        
        # Save user message
        await db.messages.insert_one(user_message.model_dump())
        
        # Initialize LLM Chat
        chat_instance = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=request.conversation_id,
            system_message="You are Maffins AI, a helpful and intelligent assistant that combines the best of ChatGPT, Gemini, and Claude."
        ).with_model(provider, model_name)
        
        # Create user message for LLM
        llm_user_message = UserMessage(text=request.message)
        
        # Get AI response
        ai_response = await chat_instance.send_message(llm_user_message)
        
        # Create assistant message
        assistant_message = Message(
            conversation_id=request.conversation_id,
            role="assistant",
            content=ai_response,
            model=request.model
        )
        
        # Save assistant message
        await db.messages.insert_one(assistant_message.model_dump())
        
        # Update conversation title if it's the first message
        if len(history) == 0:
            # Generate a short title from the first message
            title = request.message[:50] + ("..." if len(request.message) > 50 else "")
            await db.conversations.update_one(
                {"id": request.conversation_id},
                {"$set": {
                    "title": title,
                    "updated_at": datetime.now(timezone.utc).isoformat()
                }}
            )
        else:
            # Just update the timestamp
            await db.conversations.update_one(
                {"id": request.conversation_id},
                {"$set": {"updated_at": datetime.now(timezone.utc).isoformat()}}
            )
        
        return ChatResponse(
            message=user_message,
            assistant_message=assistant_message
        )
        
    except Exception as e:
        logging.error(f"Chat error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()