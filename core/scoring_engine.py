"""
Scoring Engine - Deterministic calculation of daily health scores
Implements the exact scoring algorithm from requirements
"""
from typing import Dict, Any
import config


class ScoringEngine:
    """
    Calculates health routine scores based on daily metrics
    All calculations are deterministic and follow strict rules
    """
    
    @staticmethod
    def calculate_steps_score(steps_walked: int, step_goal: int) -> Dict[str, Any]:
        """
        Calculate steps score
        Formula: (steps_walked / step_goal) * max_points
        Rule: Round to nearest integer. If steps_walked >= step_goal, score is max_points.
        """
        max_points = config.SCORING_RULES["steps"]["max_points"]
        if step_goal <= 0:
            return {"score": 0, "max_score": max_points, "details": "Invalid step goal"}
        
        if steps_walked >= step_goal:
            score = max_points
        else:
            score = round((steps_walked / step_goal) * max_points)
        
        return {
            "score": score,
            "max_score": max_points,
            "details": f"{steps_walked}/{step_goal} steps"
        }
    
    @staticmethod
    def calculate_exercise_score(exercise_minutes: int) -> Dict[str, Any]:
        """
        Calculate exercise score
        Rule: If exercise_minutes >= threshold, score is max_points. Otherwise, score is 0.
        """
        threshold = config.SCORING_RULES["exercise"]["threshold_minutes"]
        max_points = config.SCORING_RULES["exercise"]["max_points"]
        score = max_points if exercise_minutes >= threshold else 0
        
        return {
            "score": score,
            "max_score": max_points,
            "details": f"{exercise_minutes} minutes (need {threshold}+)"
        }
    
    @staticmethod
    def calculate_learning_score(topic_learned: bool) -> Dict[str, Any]:
        """
        Calculate learning score
        Rule: If topic_learned is true, score is max_points. Otherwise, score is 0.
        """
        max_points = config.SCORING_RULES["learning"]["max_points"]
        score = max_points if topic_learned else 0
        
        return {
            "score": score,
            "max_score": max_points,
            "details": "Yes" if topic_learned else "No"
        }
    
    @staticmethod
    def calculate_healthy_meals_score(healthy_meals_count: int) -> Dict[str, Any]:
        """
        Calculate healthy meals score
        Formula: healthy_meals_count * points_per_meal
        Rule: Cap strictly at max_points.
        """
        points_per_meal = config.SCORING_RULES["healthy_meals"]["points_per_meal"]
        max_meals = config.SCORING_RULES["healthy_meals"]["max_meals"]
        max_points = config.SCORING_RULES["healthy_meals"]["max_points"]
        
        # Ensure count is within valid range
        meals_count = max(0, min(healthy_meals_count, max_meals))
        score = meals_count * points_per_meal
        
        return {
            "score": score,
            "max_score": max_points,
            "details": f"{meals_count}/{max_meals} meals"
        }
    
    @staticmethod
    def calculate_calorie_tracking_score(calories_logged: bool, 
                                        calories_within_target: bool) -> Dict[str, Any]:
        """
        Calculate calorie tracking score
        Base Rule: If calories_logged is true, award logged_points.
        Bonus Rule: If calories_logged is true AND calories_within_target is true, 
                   award an additional within_target_bonus points.
        """
        max_points = config.SCORING_RULES["calorie_tracking"]["max_points"]
        logged_points = config.SCORING_RULES["calorie_tracking"]["logged_points"]
        bonus_points = config.SCORING_RULES["calorie_tracking"]["within_target_bonus"]
        
        score = 0
        status_parts = []
        
        if calories_logged:
            score += logged_points
            status_parts.append("Logged")
            
            if calories_within_target:
                score += bonus_points
                status_parts.append("Within Target")
            else:
                status_parts.append("Over/Under Target")
        else:
            status_parts.append("Not Logged")
        
        return {
            "score": score,
            "max_score": max_points,
            "details": " + ".join(status_parts)
        }
    
    @staticmethod
    def calculate_screen_time_score(screen_time_minutes: int) -> Dict[str, Any]:
        """
        Calculate screen time score
        Rule: If screen_time_minutes < threshold_hours * 60, score is max_points. Otherwise, score is 0.
        """
        max_points = config.SCORING_RULES["screen_time"]["max_points"]
        threshold_hours = config.SCORING_RULES["screen_time"]["threshold_hours"]
        threshold_minutes = int(threshold_hours * 60)
        
        score = max_points if screen_time_minutes < threshold_minutes else 0
        
        # Format display string
        hours = screen_time_minutes // 60
        mins = screen_time_minutes % 60
        time_str = f"{hours}h {mins}m" if hours > 0 else f"{mins}m"
        
        return {
            "score": score,
            "max_score": max_points,
            "details": f"{time_str} (need < {int(threshold_hours)}h)"
        }
    
    @staticmethod
    def calculate_total_score(user_input: Dict[str, Any]) -> Dict[str, Any]:
        """
        Calculate total score and breakdown for all categories
        
        Args:
            user_input: Dictionary containing required fields
        
        Returns:
            Dictionary with total_score and breakdown by category
        """
        # Calculate individual scores
        steps = ScoringEngine.calculate_steps_score(
            user_input['steps_walked'],
            user_input['step_goal']
        )
        
        exercise = ScoringEngine.calculate_exercise_score(
            user_input['exercise_minutes']
        )
        
        learning = ScoringEngine.calculate_learning_score(
            user_input['topic_learned']
        )
        
        healthy_meals = ScoringEngine.calculate_healthy_meals_score(
            user_input['healthy_meals_count']
        )
        
        calorie_tracking = ScoringEngine.calculate_calorie_tracking_score(
            user_input['calories_logged'],
            user_input['calories_within_target']
        )
        
        screen_time = ScoringEngine.calculate_screen_time_score(
            user_input.get('screen_time_minutes', 0)
        )
        
        # Calculate total
        total_score = (
            steps['score'] +
            exercise['score'] +
            learning['score'] +
            healthy_meals['score'] +
            calorie_tracking['score'] +
            screen_time['score']
        )
        
        # Build breakdown
        breakdown = {
            "steps": steps,
            "exercise": exercise,
            "learning": learning,
            "healthy_meals": healthy_meals,
            "calorie_tracking": calorie_tracking,
            "screen_time": screen_time
        }
        
        return {
            "total_score": total_score,
            "max_total_score": config.MAX_TOTAL_SCORE,
            "breakdown": breakdown,
            "user_input": user_input
        }
    
    @staticmethod
    def validate_user_input(user_input: Dict[str, Any]) -> tuple[bool, str]:
        """
        Validate user input before scoring
        Returns: (is_valid, error_message)
        """
        required_fields = [
            'steps_walked', 'step_goal', 'exercise_minutes',
            'topic_learned', 'healthy_meals_count',
            'calories_logged', 'calories_within_target',
            'screen_time_minutes'
        ]
        
        # Check all required fields present
        for field in required_fields:
            if field not in user_input:
                return False, f"Missing required field: {field}"
        
        # Validate types and ranges
        if not isinstance(user_input['steps_walked'], int) or user_input['steps_walked'] < 0:
            return False, "steps_walked must be a non-negative integer"
        
        if not isinstance(user_input['step_goal'], int) or user_input['step_goal'] <= 0:
            return False, "step_goal must be a positive integer"
        
        if not isinstance(user_input['exercise_minutes'], int) or user_input['exercise_minutes'] < 0:
            return False, "exercise_minutes must be a non-negative integer"
        
        if not isinstance(user_input['topic_learned'], bool):
            return False, "topic_learned must be a boolean"
        
        if not isinstance(user_input['healthy_meals_count'], int):
            return False, "healthy_meals_count must be an integer"
        
        if user_input['healthy_meals_count'] < 0 or user_input['healthy_meals_count'] > 3:
            return False, "healthy_meals_count must be between 0 and 3"
        
        if not isinstance(user_input['calories_logged'], bool):
            return False, "calories_logged must be a boolean"
        
        if not isinstance(user_input['calories_within_target'], bool):
            return False, "calories_within_target must be a boolean"
        
        if not isinstance(user_input['screen_time_minutes'], int) or user_input['screen_time_minutes'] < 0:
            return False, "screen_time_minutes must be a non-negative integer"
        
        return True, ""

# Made with Bob
