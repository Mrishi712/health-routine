# 🏃 Health Routine Tracker

A gamified habit-tracking application with AI-powered insights, built with LangChain, Gradio, and OpenRouter.

## ✨ Features

- **📊 Comprehensive Health Tracking**: Track steps, exercise, learning, meals, and calorie intake
- **🤖 AI-Powered Insights**: Get personalized motivational feedback using LangChain and OpenRouter
- **🔐 Multi-User Support**: Secure PIN-based authentication system
- **📈 Progress Visualization**: Interactive charts showing your performance over time
- **🔥 Streak Tracking**: Monitor your consistency with daily streak counters
- **💯 Gamified Scoring**: Earn up to 100 points daily across 5 health categories

## 🎯 Scoring System

Your daily score is calculated across 5 categories:

| Category | Max Points | Criteria |
|----------|------------|----------|
| **Steps** | 25 | Based on steps walked vs. your goal |
| **Exercise** | 20 | 20 points if ≥30 minutes, 0 otherwise |
| **Learning** | 20 | 20 points if you learned something new |
| **Healthy Meals** | 15 | 5 points per healthy meal (max 3) |
| **Calorie Tracking** | 20 | 10 for logging + 10 for staying within target |
| **TOTAL** | **100** | |

## 🚀 Quick Start

### Prerequisites

- Python 3.8 or higher
- OpenRouter API key ([Get one here](https://openrouter.ai/))

### Installation

1. **Clone or download this repository**

2. **Create and activate a virtual environment** (recommended)

**On Windows:**
```bash
# Create virtual environment
python -m venv venv

# Activate virtual environment
venv\Scripts\activate
```

**On macOS/Linux:**
```bash
# Create virtual environment
python3 -m venv venv

# Activate virtual environment
source venv/bin/activate
```

3. **Install dependencies**
```bash
pip install -r requirements.txt
```

4. **Configure your API key**

Create a `.env` file in the project root:
```bash
cp .env.example .env
```

Edit `.env` and add your OpenRouter API key:
```
OPENROUTER_API_KEY=your_api_key_here
```

5. **Run the application**
```bash
python app.py
```

6. **Access the web interface**

Open your browser and navigate to:
```
http://localhost:8502
```

## 📖 Usage Guide

### First Time Setup

1. **Create an Account**
   - Go to the "Login / Sign Up" tab
   - Fill in the "New User" form:
     - Choose a unique username
     - Enter your display name
     - Set your default step goal
     - Create a 4-digit PIN
   - Click "Create Account"

2. **Log In**
   - Enter your username and PIN
   - Click "Login"

### Daily Tracking

1. **Navigate to "Daily Input" tab**
2. **Enter your metrics**:
   - Steps walked today
   - Your step goal
   - Exercise minutes
   - Whether you learned something new
   - Number of healthy meals (0-3)
   - Calorie tracking status
3. **Click "Analyze My Day"**
4. **View your AI-generated report** with:
   - Total score out of 100
   - Breakdown by category
   - Personalized motivational insights

### View Progress

1. **Go to "My Progress" tab**
2. **Click "Refresh Data"** to see:
   - Your current and longest streak
   - Score history chart (last 30 days)
   - Category performance radar chart
   - Overall statistics

### Manage Settings

1. **Navigate to "Settings" tab**
2. **Update your profile**:
   - Change display name
   - Adjust default step goal
3. **Change your PIN** if needed
4. **Logout** when done

## 🏗️ Project Structure

```
health-routine-app/
├── app.py                      # Main Gradio application
├── config.py                   # Configuration management
├── requirements.txt            # Python dependencies
├── .env                        # Your API keys (create this)
├── .env.example               # Environment template
├── README.md                  # This file
├── auth/                      # Authentication system
│   ├── pin_auth.py           # PIN-based authentication
│   └── session_manager.py    # Session handling
├── core/                      # Core analytics engine
│   ├── analytics_agent.py    # LangChain AI agent
│   ├── scoring_engine.py     # Score calculation
│   └── report_generator.py   # Report formatting
├── database/                  # Data persistence
│   ├── models.py             # SQLite schema
│   └── repository.py         # Data access layer
├── ui/                        # User interface components
│   └── visualizations.py     # Charts and graphs
└── utils/                     # Utilities
    └── validators.py         # Input validation
```

## 🔧 Configuration

All configuration is managed through environment variables or the `.env` file:

```bash
# Required
OPENROUTER_API_KEY=your_key_here

# Optional (defaults shown)
MODEL_NAME=nvidia/nemotron-3.5-content-safety:free
PORT=8502
HOST=0.0.0.0
DATABASE_PATH=./data/health_routine.db
PIN_LENGTH=4
MAX_LOGIN_ATTEMPTS=3
LOCKOUT_DURATION_MINUTES=5
SESSION_EXPIRY_HOURS=24
```

## 🤖 AI Agent Details

The application uses LangChain with OpenRouter to provide:

- **Personalized Analysis**: AI analyzes your daily performance
- **Motivational Insights**: Encourages your strengths and suggests improvements
- **Data-Driven Feedback**: Based on your actual scores, not generic advice
- **Reasoning Capability**: Uses advanced reasoning models for better insights

### Fallback Mode

If the AI service is unavailable, the app automatically switches to rule-based insights to ensure uninterrupted functionality.

## 📊 Database

The application uses SQLite for data storage:

- **Location**: `./data/health_routine.db` (created automatically)
- **Tables**: Users, daily metrics, score history, sessions
- **Backup**: Simply copy the database file to back up your data

## 🔒 Security Features

- **PIN Hashing**: All PINs are hashed using bcrypt
- **Rate Limiting**: Protection against brute force attacks
- **Session Management**: Secure session tokens with expiration
- **Data Isolation**: Each user's data is completely isolated

## 🐛 Troubleshooting

### "Configuration Error: OPENROUTER_API_KEY is not set"
- Make sure you created a `.env` file
- Verify your API key is correctly set in the `.env` file

### "AI insights generation failed"
- Check your internet connection
- Verify your OpenRouter API key is valid
- The app will use fallback insights automatically

### "Database locked" error
- Close any other instances of the application
- Delete `./data/health_routine.db-journal` if it exists

### Port already in use
- Change the PORT in your `.env` file
- Or stop the other application using port 8502

## 📝 Tips for Best Results

1. **Be Consistent**: Track your metrics daily for accurate trends
2. **Set Realistic Goals**: Adjust your step goal to match your lifestyle
3. **Aim for 70+**: Maintain a score of 70 or higher to build streaks
4. **Review Progress**: Check your charts weekly to identify patterns
5. **Celebrate Wins**: The AI will highlight your achievements!

## 🛠️ Development

### Running in Development Mode

```bash
# Install dependencies
pip install -r requirements.txt

# Initialize database
python -m database.models

# Run the app
python app.py
```

### Testing Components

```python
# Test scoring engine
from core import ScoringEngine
user_input = {
    "steps_walked": 8000,
    "step_goal": 10000,
    "exercise_minutes": 30,
    "topic_learned": True,
    "healthy_meals_count": 2,
    "calories_logged": True,
    "calories_within_target": True
}
result = ScoringEngine.calculate_total_score(user_input)
print(result)
```

## 📄 License

This project is provided as-is for educational and personal use.

## 🤝 Contributing

This is a demonstration project. Feel free to fork and customize for your needs!

## 📧 Support

For issues or questions:
1. Check the Troubleshooting section above
2. Review the configuration in `.env`
3. Ensure all dependencies are installed

## 🎉 Acknowledgments

- **LangChain**: For the AI agent framework
- **OpenRouter**: For AI model access
- **Gradio**: For the beautiful web interface
- **Plotly**: For interactive visualizations

---

**Made with ❤️ for health and productivity enthusiasts**

Start tracking your health routine today! 🚀