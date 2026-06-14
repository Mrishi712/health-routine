"""
Data access layer for Health Routine Tracker
Provides repository classes for users and metrics
"""
import sqlite3
from datetime import datetime, date
from typing import Optional, List, Dict, Any
from .models import get_connection


class UserRepository:
    """Repository for user-related database operations"""
    
    @staticmethod
    def create_user(username: str, pin_hash: str, display_name: str, 
                   default_step_goal: int = 10000) -> Optional[int]:
        """Create a new user and return user_id"""
        try:
            conn = get_connection()
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO users (username, pin_hash, display_name, default_step_goal)
                VALUES (?, ?, ?, ?)
            """, (username, pin_hash, display_name, default_step_goal))
            user_id = cursor.lastrowid
            conn.commit()
            conn.close()
            return user_id
        except sqlite3.IntegrityError:
            return None  # Username already exists
    
    @staticmethod
    def get_user_by_username(username: str) -> Optional[Dict[str, Any]]:
        """Get user by username"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE username = ?", (username,))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None
    
    @staticmethod
    def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
        """Get user by ID"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None
    
    @staticmethod
    def update_last_login(user_id: int):
        """Update user's last login timestamp"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE users SET last_login = ? WHERE id = ?
        """, (datetime.now(), user_id))
        conn.commit()
        conn.close()
    
    @staticmethod
    def update_user_settings(user_id: int, display_name: str = None, 
                            default_step_goal: int = None, pin_hash: str = None):
        """Update user settings"""
        conn = get_connection()
        cursor = conn.cursor()
        
        updates = []
        params = []
        
        if display_name:
            updates.append("display_name = ?")
            params.append(display_name)
        if default_step_goal:
            updates.append("default_step_goal = ?")
            params.append(default_step_goal)
        if pin_hash:
            updates.append("pin_hash = ?")
            params.append(pin_hash)
        
        if updates:
            params.append(user_id)
            query = f"UPDATE users SET {', '.join(updates)} WHERE id = ?"
            cursor.execute(query, params)
            conn.commit()
        
        conn.close()
    
    @staticmethod
    def record_login_attempt(username: str, success: bool):
        """Record a login attempt"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO login_attempts (username, success)
            VALUES (?, ?)
        """, (username, success))
        conn.commit()
        conn.close()
    
    @staticmethod
    def get_recent_failed_attempts(username: str, minutes: int = 5) -> int:
        """Get count of recent failed login attempts"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT COUNT(*) as count FROM login_attempts
            WHERE username = ? 
            AND success = 0
            AND datetime(attempt_time) > datetime('now', '-' || ? || ' minutes')
        """, (username, minutes))
        result = cursor.fetchone()
        conn.close()
        return result['count'] if result else 0


class MetricsRepository:
    """Repository for metrics-related database operations"""
    
    @staticmethod
    def save_daily_metrics(user_id: int, metrics: Dict[str, Any], 
                          total_score: int, metric_date: str = None) -> bool:
        """Save or update daily metrics for a user"""
        if not metric_date:
            metric_date = date.today().isoformat()
        
        try:
            conn = get_connection()
            cursor = conn.cursor()
            
            # Insert or replace daily metrics
            cursor.execute("""
                INSERT OR REPLACE INTO daily_metrics 
                (user_id, date, steps_walked, step_goal, exercise_minutes, 
                 topic_learned, healthy_meals_count, calories_logged, 
                 calories_within_target, screen_time_minutes, total_score)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id, metric_date,
                metrics['steps_walked'], metrics['step_goal'],
                metrics['exercise_minutes'], metrics['topic_learned'],
                metrics['healthy_meals_count'], metrics['calories_logged'],
                metrics['calories_within_target'], metrics.get('screen_time_minutes', 0),
                total_score
            ))
            
            conn.commit()
            conn.close()
            return True
        except Exception as e:
            print(f"Error saving metrics: {e}")
            return False
    
    @staticmethod
    def save_score_breakdown(user_id: int, date_str: str, 
                            breakdown: Dict[str, Dict[str, int]]):
        """Save score breakdown by category"""
        conn = get_connection()
        cursor = conn.cursor()
        
        # Delete existing breakdown for this date
        cursor.execute("""
            DELETE FROM score_history WHERE user_id = ? AND date = ?
        """, (user_id, date_str))
        
        # Insert new breakdown
        for category, scores in breakdown.items():
            cursor.execute("""
                INSERT INTO score_history (user_id, date, category, score, max_score)
                VALUES (?, ?, ?, ?, ?)
            """, (user_id, date_str, category, scores['score'], scores['max_score']))
        
        conn.commit()
        conn.close()
    
    @staticmethod
    def get_daily_metrics(user_id: int, metric_date: str = None) -> Optional[Dict[str, Any]]:
        """Get daily metrics for a specific date"""
        if not metric_date:
            metric_date = date.today().isoformat()
        
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM daily_metrics 
            WHERE user_id = ? AND date = ?
        """, (user_id, metric_date))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None
    
    @staticmethod
    def get_score_history(user_id: int, days: int = 30) -> List[Dict[str, Any]]:
        """Get score history for the last N days"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT date, total_score FROM daily_metrics
            WHERE user_id = ?
            ORDER BY date DESC
            LIMIT ?
        """, (user_id, days))
        rows = cursor.fetchall()
        conn.close()
        return [dict(row) for row in rows]
    
    @staticmethod
    def get_category_breakdown(user_id: int, metric_date: str = None) -> List[Dict[str, Any]]:
        """Get score breakdown by category for a specific date"""
        if not metric_date:
            metric_date = date.today().isoformat()
        
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT category, score, max_score FROM score_history
            WHERE user_id = ? AND date = ?
        """, (user_id, metric_date))
        rows = cursor.fetchall()
        conn.close()
        return [dict(row) for row in rows]
    
    @staticmethod
    def calculate_streak(user_id: int, threshold_score: int = 70) -> Dict[str, int]:
        """Calculate current and longest streak of days with score >= threshold"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT date, total_score FROM daily_metrics
            WHERE user_id = ?
            ORDER BY date DESC
        """, (user_id,))
        rows = cursor.fetchall()
        conn.close()
        
        if not rows:
            return {"current_streak": 0, "longest_streak": 0}
        
        current_streak = 0
        longest_streak = 0
        temp_streak = 0
        
        # Calculate current streak (from most recent date)
        for i, row in enumerate(rows):
            if row['total_score'] >= threshold_score:
                if i == 0 or (i > 0 and _is_consecutive_day(rows[i-1]['date'], row['date'])):
                    current_streak += 1
                    temp_streak += 1
                else:
                    break
            else:
                break
        
        # Calculate longest streak
        temp_streak = 0
        for i, row in enumerate(rows):
            if row['total_score'] >= threshold_score:
                temp_streak += 1
                longest_streak = max(longest_streak, temp_streak)
            else:
                temp_streak = 0
        
        return {
            "current_streak": current_streak,
            "longest_streak": max(longest_streak, current_streak)
        }
    
    @staticmethod
    def get_user_statistics(user_id: int) -> Dict[str, Any]:
        """Get overall statistics for a user"""
        conn = get_connection()
        cursor = conn.cursor()
        
        cursor.execute("""
            SELECT 
                COUNT(*) as total_days,
                AVG(total_score) as avg_score,
                MAX(total_score) as best_score,
                MIN(total_score) as worst_score
            FROM daily_metrics
            WHERE user_id = ?
        """, (user_id,))
        
        row = cursor.fetchone()
        conn.close()
        
        if row and row['total_days'] > 0:
            return dict(row)
        return {
            "total_days": 0,
            "avg_score": 0,
            "best_score": 0,
            "worst_score": 0
        }


def _is_consecutive_day(date1: str, date2: str) -> bool:
    """Check if two dates are consecutive days"""
    from datetime import datetime, timedelta
    d1 = datetime.fromisoformat(date1).date()
    d2 = datetime.fromisoformat(date2).date()
    return abs((d1 - d2).days) == 1

# Made with Bob
