"""
Health Routine Tracker - Main Application
Flask-based habit-tracking API and SPA Router with AI-powered insights
"""
import os
from datetime import date
from typing import Optional, Tuple
from flask import Flask, request, jsonify, render_template, make_response
import config
from database import init_database, UserRepository, MetricsRepository
from auth import PINAuthenticator, SessionManager
from core import ScoringEngine, AnalyticsAgent, ReportGenerator
from utils import InputValidator

app = Flask(__name__, template_folder='templates', static_folder='static')

# Global state for analytics agent
analytics_agent = None


def initialize_app():
    """Initialize the application components"""
    global analytics_agent
    
    # Validate configuration
    try:
        config.validate_config()
    except ValueError as e:
        print(f"[ERROR] Configuration Error: {e}")
        print("Please create a .env file with your OPENROUTER_API_KEY")
        return False
    
    # Initialize database
    init_database()
    
    # Initialize analytics agent
    try:
        analytics_agent = AnalyticsAgent()
        print("[OK] Analytics agent initialized")
    except Exception as e:
        print(f"[WARN] Warning: Could not initialize AI agent: {e}")
        print("The app will use fallback insights")
    
    return True


# Helper: Get logged-in user from request cookies
def get_current_user():
    session_id = request.cookies.get("session_id")
    if not session_id:
        return None
    user_id = SessionManager.validate_session(session_id)
    if user_id:
        return UserRepository.get_user_by_id(user_id)
    return None


# Route: Main Dashboard Index
@app.route("/")
def index():
    return render_template("index.html")


# API: Auth Status Check
@app.route("/api/auth/status", methods=["GET"])
def auth_status():
    user = get_current_user()
    if user:
        # Avoid leaking pin_hash to client
        user_data = dict(user)
        if "pin_hash" in user_data:
            del user_data["pin_hash"]
        return jsonify({
            "logged_in": True,
            "user_id": user["id"],
            "user": user_data
        })
    return jsonify({"logged_in": False})


# API: Register Account
@app.route("/api/auth/register", methods=["POST"])
def register():
    data = request.json or {}
    username = data.get("username", "")
    display_name = data.get("display_name", "")
    step_goal = data.get("step_goal", 10000)
    pin = data.get("pin", "")
    confirm_pin = data.get("confirm_pin", "")
    
    try:
        step_goal = int(step_goal)
    except ValueError:
        return jsonify({"success": False, "message": "Step goal must be a valid number"}), 400

    success, message, user_id = PINAuthenticator.create_user(
        username, pin, confirm_pin, display_name, step_goal
    )
    
    if success:
        session_id = SessionManager.create_session(user_id)
        response = make_response(jsonify({
            "success": True, 
            "message": f"✅ {message} You are now logged in!"
        }))
        response.set_cookie(
            "session_id", 
            session_id, 
            httponly=True, 
            max_age=config.SESSION_EXPIRY_HOURS * 3600,
            samesite="Lax"
        )
        return response
    else:
        return jsonify({"success": False, "message": f"❌ {message}"}), 400


# API: Login
@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.json or {}
    username = data.get("username", "")
    pin = data.get("pin", "")
    
    success, message, user_id = PINAuthenticator.login(username, pin)
    
    if success:
        session_id = SessionManager.create_session(user_id)
        response = make_response(jsonify({
            "success": True, 
            "message": f"✅ {message}"
        }))
        response.set_cookie(
            "session_id", 
            session_id, 
            httponly=True, 
            max_age=config.SESSION_EXPIRY_HOURS * 3600,
            samesite="Lax"
        )
        return response
    else:
        return jsonify({"success": False, "message": f"❌ {message}"}), 400


# API: Logout
@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session_id = request.cookies.get("session_id")
    if session_id:
        SessionManager.delete_session(session_id)
    
    response = make_response(jsonify({
        "success": True, 
        "message": "👋 Logged out successfully!"
    }))
    response.delete_cookie("session_id")
    return response


# API: Submit Daily Metrics
@app.route("/api/metrics/submit", methods=["POST"])
def submit_metrics():
    user = get_current_user()
    if not user:
        return jsonify({"success": False, "message": "Unauthorized session"}), 401
    
    user_id = user["id"]
    data = request.json or {}
    
    steps = data.get("steps", 0)
    step_goal = data.get("step_goal", 10000)
    exercise = data.get("exercise", 0)
    meals = data.get("meals", 0)
    learned = data.get("learned", False)
    logged = data.get("logged", False)
    within_target = data.get("within_target", False)
    screen_time = data.get("screen_time", 0)
    
    # Sanitize inputs
    steps, step_goal, exercise, meals, screen_time = InputValidator.sanitize_inputs(
        steps, step_goal, exercise, meals, screen_time
    )
    
    # Build user input
    user_input = {
        "steps_walked": steps,
        "step_goal": step_goal,
        "exercise_minutes": exercise,
        "topic_learned": learned,
        "healthy_meals_count": meals,
        "calories_logged": logged,
        "calories_within_target": within_target,
        "screen_time_minutes": screen_time
    }
    
    # Validate input
    valid, error = ScoringEngine.validate_user_input(user_input)
    if not valid:
        return jsonify({"success": False, "message": error}), 400
    
    # Calculate scores
    score_data = ScoringEngine.calculate_total_score(user_input)
    
    # Save to database
    today = date.today().isoformat()
    MetricsRepository.save_daily_metrics(
        user_id, user_input, score_data['total_score'], today
    )
    
    # Save score breakdown
    breakdown_for_db = {
        key: {"score": val["score"], "max_score": val["max_score"]}
        for key, val in score_data['breakdown'].items()
    }
    MetricsRepository.save_score_breakdown(user_id, today, breakdown_for_db)
    
    # Generate AI insights
    user_name = user["display_name"]
    global analytics_agent
    if analytics_agent:
        try:
            insights = analytics_agent.generate_insights(score_data, user_name)
        except Exception as e:
            print(f"AI insights failed: {e}")
            insights = analytics_agent._generate_fallback_insights(score_data, user_name)
    else:
        insights = AnalyticsAgent()._generate_fallback_insights(score_data, user_name)
    
    # Attach insights and generate HTML report
    score_data["insights"] = insights
    report_html = ReportGenerator.generate_daily_report(score_data, insights)
    
    return jsonify({
        "success": True, 
        "report_data": score_data,
        "report_html": report_html
    })


# API: Fetch Progress History & Statistics
@app.route("/api/metrics/progress", methods=["GET"])
def metrics_progress():
    user = get_current_user()
    if not user:
        return jsonify({"success": False, "message": "Unauthorized session"}), 401
    
    user_id = user["id"]
    today = date.today().isoformat()
    
    # Retrieve metrics history, category breakdown, streaks, and stats
    history = MetricsRepository.get_score_history(user_id, days=30)
    breakdown = MetricsRepository.get_category_breakdown(user_id, today)
    streak = MetricsRepository.calculate_streak(user_id)
    stats = MetricsRepository.get_user_statistics(user_id)
    
    # Check if user has logged metrics for today. If so, return formatted report info
    today_metrics = MetricsRepository.get_daily_metrics(user_id, today)
    today_report = None
    if today_metrics:
        user_input = {
            "steps_walked": today_metrics['steps_walked'],
            "step_goal": today_metrics['step_goal'],
            "exercise_minutes": today_metrics['exercise_minutes'],
            "topic_learned": bool(today_metrics['topic_learned']),
            "healthy_meals_count": today_metrics['healthy_meals_count'],
            "calories_logged": bool(today_metrics['calories_logged']),
            "calories_within_target": bool(today_metrics['calories_within_target']),
            "screen_time_minutes": today_metrics.get('screen_time_minutes', 0)
        }
        score_data = ScoringEngine.calculate_total_score(user_input)
        
        user_name = user["display_name"]
        global analytics_agent
        if analytics_agent:
            try:
                insights = analytics_agent.generate_insights(score_data, user_name)
            except Exception as e:
                insights = analytics_agent._generate_fallback_insights(score_data, user_name)
        else:
            insights = AnalyticsAgent()._generate_fallback_insights(score_data, user_name)
            
        score_data["insights"] = insights
        today_report = score_data
        
    return jsonify({
        "success": True,
        "history": history,
        "breakdown": breakdown,
        "streak": streak,
        "stats": stats,
        "today_report": today_report
    })


# API: Update User Settings
@app.route("/api/settings/update", methods=["POST"])
def settings_update():
    user = get_current_user()
    if not user:
        return jsonify({"success": False, "message": "Unauthorized session"}), 401
    
    user_id = user["id"]
    data = request.json or {}
    display_name = data.get("display_name", "")
    step_goal = data.get("step_goal")
    
    if display_name and len(display_name) < 2:
        return jsonify({"success": False, "message": "❌ Display name must be at least 2 characters"}), 400
    
    if step_goal:
        try:
            step_goal = int(step_goal)
            if step_goal < 1000 or step_goal > 100000:
                raise ValueError
        except ValueError:
            return jsonify({"success": False, "message": "❌ Step goal must be between 1,000 and 100,000"}), 400
    
    UserRepository.update_user_settings(
        user_id,
        display_name=display_name if display_name else None,
        default_step_goal=step_goal if step_goal else None
    )
    
    return jsonify({"success": True, "message": "✅ Settings updated successfully!"})


# API: Change PIN Code
@app.route("/api/settings/change-pin", methods=["POST"])
def settings_change_pin():
    user = get_current_user()
    if not user:
        return jsonify({"success": False, "message": "Unauthorized session"}), 401
    
    user_id = user["id"]
    data = request.json or {}
    old_pin = data.get("old_pin", "")
    new_pin = data.get("new_pin", "")
    confirm_new_pin = data.get("confirm_new_pin", "")
    
    success, message = PINAuthenticator.change_pin(
        user_id, old_pin, new_pin, confirm_new_pin
    )
    
    if success:
        return jsonify({"success": True, "message": f"✅ {message}"})
    return jsonify({"success": False, "message": f"❌ {message}"}), 400


def main():
    """Main application entry point"""
    print("[INFO] Starting Flask Health Routine Tracker...")
    
    if not initialize_app():
        print("[ERROR] Failed to initialize application components")
        return
    
    print(f"[OK] Application initialized successfully")
    print(f"[INFO] Starting server on {config.HOST}:{config.PORT}")
    
    # Run the Flask app
    app.run(
        host=config.HOST,
        port=config.PORT,
        debug=False
    )


if __name__ == "__main__":
    main()
