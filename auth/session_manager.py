"""
Session management for user authentication
Handles session creation, validation, and cleanup
"""
import uuid
import sqlite3
from datetime import datetime, timedelta
from typing import Optional
import health-routine.config
from database.models import get_connection
from database.repository import UserRepository


class SessionManager:
    """Manages user sessions for authentication persistence"""
    
    @staticmethod
    def create_session(user_id: int) -> str:
        """
        Create a new session for a user
        Returns: session_id
        """
        session_id = str(uuid.uuid4())
        
        conn = get_connection()
        cursor = conn.cursor()
        
        # Delete any existing sessions for this user (single session per user)
        cursor.execute("DELETE FROM user_sessions WHERE user_id = ?", (user_id,))
        
        # Create new session
        cursor.execute("""
            INSERT INTO user_sessions (session_id, user_id)
            VALUES (?, ?)
        """, (session_id, user_id))
        
        conn.commit()
        conn.close()
        
        return session_id
    
    @staticmethod
    def validate_session(session_id: str) -> Optional[int]:
        """
        Validate a session and return user_id if valid
        Returns: user_id or None if invalid/expired
        """
        if not session_id:
            return None
        
        conn = get_connection()
        cursor = conn.cursor()
        
        cursor.execute("""
            SELECT user_id, created_at FROM user_sessions
            WHERE session_id = ?
        """, (session_id,))
        
        row = cursor.fetchone()
        conn.close()
        
        if not row:
            return None
        
        # Check if session has expired
        created_at = datetime.fromisoformat(row['created_at'])
        expiry_time = created_at + timedelta(hours=config.SESSION_EXPIRY_HOURS)
        
        if datetime.now() > expiry_time:
            # Session expired, delete it
            SessionManager.delete_session(session_id)
            return None
        
        return row['user_id']
    
    @staticmethod
    def delete_session(session_id: str):
        """Delete a session (logout)"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM user_sessions WHERE session_id = ?", (session_id,))
        conn.commit()
        conn.close()
    
    @staticmethod
    def delete_user_sessions(user_id: int):
        """Delete all sessions for a user"""
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM user_sessions WHERE user_id = ?", (user_id,))
        conn.commit()
        conn.close()
    
    @staticmethod
    def cleanup_expired_sessions():
        """Remove all expired sessions from database"""
        conn = get_connection()
        cursor = conn.cursor()
        
        expiry_threshold = datetime.now() - timedelta(hours=config.SESSION_EXPIRY_HOURS)
        
        cursor.execute("""
            DELETE FROM user_sessions
            WHERE datetime(created_at) < ?
        """, (expiry_threshold,))
        
        deleted_count = cursor.rowcount
        conn.commit()
        conn.close()
        
        return deleted_count
    
    @staticmethod
    def get_user_from_session(session_id: str) -> Optional[dict]:
        """
        Get full user details from session
        Returns: user dict or None
        """
        user_id = SessionManager.validate_session(session_id)
        if user_id:
            return UserRepository.get_user_by_id(user_id)
        return None

# Made with Bob
