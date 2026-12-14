
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers.auth import router as auth_router
from routers.password import router as password_router
from routers.users import router as users_router
from routers.department import router as department_router
from routers.role import router as role_router
from routers.documents import router as documents_router
from routers.ai_assistant import router as ai_assistant_router
from routers.chat_history import router as chat_history_router

app = FastAPI(
    title="Company Document AI",
    description="API for company document management and intelligent search",
    version="0.1.0",
)
# Allow the React development server to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
   allow_origins=[
    "http://localhost:5173",
],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register authentication routes
app.include_router(auth_router)
app.include_router(password_router)
app.include_router(users_router)
app.include_router(department_router)
app.include_router(role_router)
app.include_router(documents_router)
app.include_router(ai_assistant_router)
app.include_router(chat_history_router)

@app.get("/")
def root():
    return {
        "message": "Company Document AI API is running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "company-doc-ai"
    }