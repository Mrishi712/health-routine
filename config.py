"""
Configuration management for Health Routine Tracker
Loads settings from environment variables or .env file
"""
import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from .env file if it exists
load_dotenv()

# Project root directory
ROOT_DIR = Path(__file__).parent

# OpenRouter API Configuration
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
MODEL_NAME = os.getenv("MODEL_NAME", "nvidia/nemotron-3.5-content-safety:free")

# Server Configuration
PORT = int(os.getenv("PORT", "8502"))
HOST = os.getenv("HOST", "0.0.0.0")

# Database Configuration
DATABASE_PATH = os.getenv("DATABASE_PATH", "./data/health_routine.db")
DATA_DIR = Path(DATABASE_PATH).parent

# Authentication Configuration
PIN_LENGTH = int(os.getenv("PIN_LENGTH", "4"))
MAX_LOGIN_ATTEMPTS = int(os.getenv("MAX_LOGIN_ATTEMPTS", "3"))
LOCKOUT_DURATION_MINUTES = int(os.getenv("LOCKOUT_DURATION_MINUTES", "5"))
SESSION_EXPIRY_HOURS = int(os.getenv("SESSION_EXPIRY_HOURS", "24"))
BCRYPT_ROUNDS = int(os.getenv("BCRYPT_ROUNDS", "12"))

# Scoring Configuration (from requirements)
SCORING_RULES = {
    "steps": {
        "max_points": 20,
        "description": "Steps walked vs goal"
    },
    "exercise": {
        "max_points": 20,
        "threshold_minutes": 30,
        "description": "Exercise duration"
    },
    "learning": {
        "max_points": 20,
        "description": "Topic learned today"
    },
    "healthy_meals": {
        "max_points": 10,
        "points_per_meal": 5,
        "max_meals": 2,
        "description": "Healthy meals consumed"
    },
    "calorie_tracking": {
        "max_points": 20,
        "logged_points": 10,
        "within_target_bonus": 10,
        "description": "Calorie logging and target"
    },
    "screen_time": {
        "max_points": 10,
        "threshold_hours": 3.0,
        "description": "Screen on time under 3 hours"
    }
}

# Total possible score
MAX_TOTAL_SCORE = sum(rule["max_points"] for rule in SCORING_RULES.values())

# Ensure data directory exists
DATA_DIR.mkdir(parents=True, exist_ok=True)

def validate_config():
    """Validate that required configuration is present"""
    if not OPENROUTER_API_KEY:
        raise ValueError(
            "OPENROUTER_API_KEY is not set. Please create a .env file "
            "with your OpenRouter API key or set it as an environment variable."
        )
    return True

# Made with Bob
