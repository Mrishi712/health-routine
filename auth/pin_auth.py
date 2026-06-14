"""
PIN-based authentication system
Handles user creation and login with 4-digit PIN
"""
import bcrypt
import re
from typing import Optional, Tuple
import health-routine.config
from database.repository import UserRepository


class PINAuthenticator:
    """Handles PIN-based authentication for users"""
    
    @staticmethod
    def validate_pin_format(pin: str) -> Tuple[bool, str]:
        """
        Validate PIN format (must be exactly 4 digits)
        Returns: (is_valid, error_message)
        """
        if not pin:
            return False, "PIN cannot be empty"
        
        if not pin.isdigit():
            return False, "PIN must contain only digits"
        
        if len(pin) != config.PIN_LENGTH:
            return False, f"PIN must be exactly {config.PIN_LENGTH} digits"
        
        return True, ""
    
    @staticmethod
    def validate_username(username: str) -> Tuple[bool, str]:
        """
        Validate username format
        Returns: (is_valid, error_message)
        """
        if not username:
            return False, "Username cannot be empty"
        
        if len(username) < 3:
            return False, "Username must be at least 3 characters"
        
        if len(username) > 20:
            return False, "Username must be at most 20 characters"
        
        # Allow alphanumeric and underscores only
        if not re.match(r'^[a-zA-Z0-9_]+$', username):
            return False, "Username can only contain letters, numbers, and underscores"
        
        return True, ""
    
    @staticmethod
    def validate_display_name(display_name: str) -> Tuple[bool, str]:
        """
        Validate display name
        Returns: (is_valid, error_message)
        """
        if not display_name:
            return False, "Display name cannot be empty"
        
        if len(display_name) < 2:
            return False, "Display name must be at least 2 characters"
        
        if len(display_name) > 50:
            return False, "Display name must be at most 50 characters"
        
        return True, ""
    
    @staticmethod
    def hash_pin(pin: str) -> str:
        """Hash a PIN using bcrypt"""
        salt = bcrypt.gensalt(rounds=config.BCRYPT_ROUNDS)
        pin_hash = bcrypt.hashpw(pin.encode('utf-8'), salt)
        return pin_hash.decode('utf-8')
    
    @staticmethod
    def verify_pin(pin: str, pin_hash: str) -> bool:
        """Verify a PIN against its hash"""
        try:
            return bcrypt.checkpw(pin.encode('utf-8'), pin_hash.encode('utf-8'))
        except Exception:
            return False
    
    @staticmethod
    def check_rate_limit(username: str) -> Tuple[bool, str]:
        """
        Check if user has exceeded login attempt rate limit
        Returns: (is_allowed, error_message)
        """
        failed_attempts = UserRepository.get_recent_failed_attempts(
            username, 
            config.LOCKOUT_DURATION_MINUTES
        )
        
        if failed_attempts >= config.MAX_LOGIN_ATTEMPTS:
            return False, f"Too many failed attempts. Please try again in {config.LOCKOUT_DURATION_MINUTES} minutes."
        
        return True, ""
    
    @staticmethod
    def create_user(username: str, pin: str, confirm_pin: str, 
                   display_name: str, default_step_goal: int = 10000) -> Tuple[bool, str, Optional[int]]:
        """
        Create a new user account
        Returns: (success, message, user_id)
        """
        # Validate username
        valid, error = PINAuthenticator.validate_username(username)
        if not valid:
            return False, error, None
        
        # Validate display name
        valid, error = PINAuthenticator.validate_display_name(display_name)
        if not valid:
            return False, error, None
        
        # Validate PIN format
        valid, error = PINAuthenticator.validate_pin_format(pin)
        if not valid:
            return False, error, None
        
        # Check PIN confirmation
        if pin != confirm_pin:
            return False, "PINs do not match", None
        
        # Check if username already exists
        existing_user = UserRepository.get_user_by_username(username)
        if existing_user:
            return False, "Username already exists", None
        
        # Hash PIN and create user
        pin_hash = PINAuthenticator.hash_pin(pin)
        user_id = UserRepository.create_user(username, pin_hash, display_name, default_step_goal)
        
        if user_id:
            return True, "Account created successfully!", user_id
        else:
            return False, "Failed to create account. Please try again.", None
    
    @staticmethod
    def login(username: str, pin: str) -> Tuple[bool, str, Optional[int]]:
        """
        Authenticate a user with username and PIN
        Returns: (success, message, user_id)
        """
        # Validate inputs
        valid, error = PINAuthenticator.validate_username(username)
        if not valid:
            return False, error, None
        
        valid, error = PINAuthenticator.validate_pin_format(pin)
        if not valid:
            return False, error, None
        
        # Check rate limit
        allowed, error = PINAuthenticator.check_rate_limit(username)
        if not allowed:
            return False, error, None
        
        # Get user from database
        user = UserRepository.get_user_by_username(username)
        if not user:
            UserRepository.record_login_attempt(username, False)
            return False, "Invalid username or PIN", None
        
        # Verify PIN
        if PINAuthenticator.verify_pin(pin, user['pin_hash']):
            # Successful login
            UserRepository.record_login_attempt(username, True)
            UserRepository.update_last_login(user['id'])
            return True, f"Welcome back, {user['display_name']}!", user['id']
        else:
            # Failed login
            UserRepository.record_login_attempt(username, False)
            
            # Check remaining attempts
            failed_attempts = UserRepository.get_recent_failed_attempts(
                username, 
                config.LOCKOUT_DURATION_MINUTES
            )
            remaining = config.MAX_LOGIN_ATTEMPTS - failed_attempts
            
            if remaining > 0:
                return False, f"Invalid PIN. {remaining} attempts remaining.", None
            else:
                return False, f"Too many failed attempts. Please try again in {config.LOCKOUT_DURATION_MINUTES} minutes.", None
    
    @staticmethod
    def change_pin(user_id: int, old_pin: str, new_pin: str, confirm_new_pin: str) -> Tuple[bool, str]:
        """
        Change user's PIN
        Returns: (success, message)
        """
        # Get user
        user = UserRepository.get_user_by_id(user_id)
        if not user:
            return False, "User not found"
        
        # Verify old PIN
        if not PINAuthenticator.verify_pin(old_pin, user['pin_hash']):
            return False, "Current PIN is incorrect"
        
        # Validate new PIN
        valid, error = PINAuthenticator.validate_pin_format(new_pin)
        if not valid:
            return False, error
        
        # Check confirmation
        if new_pin != confirm_new_pin:
            return False, "New PINs do not match"
        
        # Check if new PIN is same as old
        if old_pin == new_pin:
            return False, "New PIN must be different from current PIN"
        
        # Hash and update PIN
        new_pin_hash = PINAuthenticator.hash_pin(new_pin)
        UserRepository.update_user_settings(user_id, pin_hash=new_pin_hash)
        
        return True, "PIN changed successfully!"

# Made with Bob
