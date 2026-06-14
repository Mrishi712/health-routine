"""
Input validation utilities
Validates user inputs before processing
"""
from typing import Tuple


class InputValidator:
    """Validates user inputs for the health tracking application"""
    
    @staticmethod
    def validate_steps(steps: int, goal: int) -> Tuple[bool, str]:
        """Validate steps input"""
        if not isinstance(steps, (int, float)):
            return False, "Steps must be a number"
        
        steps = int(steps)
        if steps < 0:
            return False, "Steps cannot be negative"
        
        if steps > 100000:
            return False, "Steps value seems unrealistic (max 100,000)"
        
        if not isinstance(goal, (int, float)):
            return False, "Step goal must be a number"
        
        goal = int(goal)
        if goal <= 0:
            return False, "Step goal must be positive"
        
        if goal > 100000:
            return False, "Step goal seems unrealistic (max 100,000)"
        
        return True, ""
    
    @staticmethod
    def validate_exercise_minutes(minutes: int) -> Tuple[bool, str]:
        """Validate exercise minutes input"""
        if not isinstance(minutes, (int, float)):
            return False, "Exercise minutes must be a number"
        
        minutes = int(minutes)
        if minutes < 0:
            return False, "Exercise minutes cannot be negative"
        
        if minutes > 1440:  # 24 hours
            return False, "Exercise minutes cannot exceed 24 hours (1440 minutes)"
        
        return True, ""
    
    @staticmethod
    def validate_healthy_meals(count: int) -> Tuple[bool, str]:
        """Validate healthy meals count"""
        if not isinstance(count, (int, float)):
            return False, "Healthy meals count must be a number"
        
        count = int(count)
        if count < 0 or count > 3:
            return False, "Healthy meals count must be between 0 and 3"
        
        return True, ""
    
    @staticmethod
    def sanitize_inputs(steps: any, goal: any, exercise: any, 
                       meals: any, screen_time: any = 0) -> Tuple[int, int, int, int, int]:
        """
        Sanitize and convert inputs to proper types
        Returns: (steps, goal, exercise, meals, screen_time) as integers
        """
        try:
            steps = int(float(steps)) if steps else 0
            goal = int(float(goal)) if goal else 10000
            exercise = int(float(exercise)) if exercise else 0
            meals = int(float(meals)) if meals else 0
            screen_time = int(float(screen_time)) if screen_time else 0
            
            # Clamp values to valid ranges
            steps = max(0, min(steps, 100000))
            goal = max(1, min(goal, 100000))
            exercise = max(0, min(exercise, 1440))
            meals = max(0, min(meals, 3))
            screen_time = max(0, min(screen_time, 1440))
            
            return steps, goal, exercise, meals, screen_time
        except (ValueError, TypeError):
            # Return safe defaults
            return 0, 10000, 0, 0, 0

# Made with Bob
